import argparse
import asyncio
import json
import math
import os
import subprocess
import threading
import tempfile
import wave
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright


ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / 'frontend' / 'docket-evidence.v2.json'
OUTPUT_PATH = ROOT / 'docs' / 'submission' / 'conflict-docket-demo.mp4'
REPORT_PATH = ROOT / 'docs' / 'submission' / 'viewport-check-v2.json'
WIDTH, HEIGHT, FPS = 1920, 1080, 30
NARRATION = (
    'Recusal turns fictional grant disclosures into public case files. Each case stores the frozen clause '
    'and both deadlines when opened. Validators independently check the disclosed conduct and agree on a '
    'relevant passage and relationship. Contract code applies the 24-month rule only after a supported date. '
    'The docket shows each register entry beside the before-and-after totals. Round two replaces the conflicted '
    'reviewer on application A while keeping that wallet eligible on application B. The former reviewer is '
    'rejected for A’s frozen seat, and the alternate casts the A vote. The same reviewer’s B vote remains '
    'counted. The wallet-free audit recomputes both tallies from finalized receipts. Changing the reported A '
    'tally makes the independent audit fail.'
)
CAPTIONS = {
    'docket': 'Seven fictional disclosures. One public, wallet-free docket.',
    'clear-conflict': 'The case file keeps the frozen clause, agreed quote, date, and register entry together.',
    'clear-no-conflict': 'The same policy is applied to a disclosed relationship with a different outcome.',
    'boundary-23-months': 'Code applies the supported date to the frozen 24-month window.',
    'unusable-date': 'An unusable date stays insufficient; the unresolved seat can expire vacant.',
    'roster': 'Round two replaces the reviewer on A and retains the same reviewer on B.',
    'audit-pass': 'Recorded receipts and current reads produce a receipt-recomputed tally.',
    'audit-altered': 'The altered report is rejected because its tally differs from the evidence.',
}


def run(command, **kwargs):
    return subprocess.run(command, check=True, **kwargs)


async def capture(base_url, folder, manifest):
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True, channel='chrome')
        context = await browser.new_context(viewport={'width': 1440, 'height': 960}, device_scale_factor=1)
        oidc_token = os.environ.get('VERCEL_OIDC_TOKEN')
        if oidc_token:
            async def add_preview_auth(route):
                headers = route.request.headers
                headers['x-vercel-trusted-oidc-idp-token'] = oidc_token
                await route.continue_(headers=headers)

            await context.route(f'{base_url.rstrip("/")}/**', add_preview_auth)
        page = await context.new_page()
        page_errors = []
        page.on('pageerror', lambda error: page_errors.append(str(error)))
        checks = []
        screenshots = {}

        await page.goto(f'{base_url}/docket.html', wait_until='domcontentloaded')
        await page.locator('#liveStatus').wait_for(state='visible', timeout=120000)
        await page.wait_for_function(
            "(() => { const value = document.querySelector('#liveStatus')?.textContent.trim() || ''; return value.includes('FINALIZED') || value.toLowerCase().includes('unavailable'); })()",
            timeout=120000)
        await page.wait_for_function(
            "document.querySelectorAll('#caseList .docket-case-link').length > 0", timeout=120000)
        if await page.evaluate('window.innerWidth') != 1440 or await page.evaluate('window.innerHeight') != 960:
            raise RuntimeError('Docket viewport did not open at 1440x960.')
        docket_status = (await page.locator('#liveStatus').inner_text()).strip()
        if 'FINALIZED' not in docket_status:
            raise RuntimeError(f'Round 2 read is not finalized: {docket_status}')
        checks.append({'page': 'docket.html', 'directLoad': True, 'viewport': '1440x960', 'status': docket_status})
        screenshots['docket'] = folder / 'docket.png'
        await page.screenshot(path=str(screenshots['docket']))
        screenshot_links = await page.locator('#caseList .docket-case-link').count()
        expected_cases = len(manifest.get('cases', []))
        if screenshot_links != expected_cases or expected_cases < 1:
            raise RuntimeError(f'Docket listed {screenshot_links} cases; evidence contains {expected_cases}.')

        case_by_label = {item['label']: item for item in manifest['cases']}
        for item in manifest['cases']:
            case_id = str(item['caseId'])
            url = f'{base_url}/case.html?id={case_id}'
            await page.goto(url, wait_until='domcontentloaded')
            await page.wait_for_function(
                "document.querySelector('#caseNumber')?.textContent.startsWith('Case ') || "
                "document.querySelector('#caseTitle')?.textContent === 'Case file unavailable'",
                timeout=120000)
            title = (await page.locator('#caseTitle').inner_text()).strip()
            case_number = (await page.locator('#caseNumber').inner_text()).strip()
            if title == 'Case file unavailable' or f'case {case_id}' not in case_number.casefold():
                raise RuntimeError(f'Direct case page failed for case {case_id}: {title} / {case_number}')
            verdict = (await page.locator('#verdict').inner_text()).strip()
            if await page.evaluate('window.innerWidth') != 1440 or await page.evaluate('window.innerHeight') != 960:
                raise RuntimeError(f'Case {case_id} did not keep the requested 1440x960 viewport.')
            checks.append({'page': f'case.html?id={case_id}', 'case': item['label'],
                'directLoad': True, 'walletFree': await page.locator('#connectButton').count() == 0,
                'verdict': verdict, 'title': title.replace('\n', ' ')})
            screenshot_key = item['label']
            screenshots[screenshot_key] = folder / f'{screenshot_key}.png'
            await page.screenshot(path=str(screenshots[screenshot_key]))

        featured_id = str(manifest['caseIds'].get('clear-conflict', ''))
        await page.goto(f'{base_url}/', wait_until='domcontentloaded')
        await page.wait_for_function(
            "document.querySelector('#inspectRulingLink')?.getAttribute('href')?.includes('case.html?id=')",
            timeout=120000)
        inspect_href = await page.locator('#inspectRulingLink').get_attribute('href')
        if featured_id and featured_id not in inspect_href:
            raise RuntimeError('Inspect this ruling did not link directly to the featured case file.')
        await page.locator('#inspectRulingLink').click()
        await page.wait_for_url('**/case.html?id=*', timeout=30000)
        checks.append({'page': 'Inspect this ruling', 'directCaseLink': inspect_href,
            'walletFree': await page.locator('#connectButton').count() == 0})

        await page.goto(f'{base_url}/docket.html', wait_until='domcontentloaded')
        await page.locator('#liveStatus').wait_for(state='visible', timeout=120000)
        await page.locator('#rosterComparison').scroll_into_view_if_needed()
        screenshots['roster'] = folder / 'roster.png'
        await page.screenshot(path=str(screenshots['roster']))

        await page.goto(f'{base_url}/docket-audit.html', wait_until='domcontentloaded')
        await page.locator('#auditStatus').wait_for(state='visible', timeout=120000)
        await page.wait_for_function(
            "['PASS','FAIL','INCOMPLETE'].includes(document.querySelector('#auditStatus')?.textContent.trim())",
            timeout=300000)
        audit_status = (await page.locator('#auditStatus').inner_text()).strip()
        if audit_status != 'PASS':
            details = (await page.locator('#auditChecks').inner_text()).strip()
            raise RuntimeError(f'Two-round audit returned {audit_status}: {details}')
        if await page.evaluate('window.innerWidth') != 1440 or await page.evaluate('window.innerHeight') != 960:
            raise RuntimeError('Audit page did not open at 1440x960.')
        checks.append({'page': 'docket-audit.html', 'directLoad': True, 'viewport': '1440x960', 'status': audit_status})
        screenshots['audit-pass'] = folder / 'audit-pass.png'
        await page.screenshot(path=str(screenshots['audit-pass']))
        await page.locator('#tamperButton').click()
        await page.wait_for_function(
            "document.querySelector('#tamperStatus')?.textContent.includes('Altered report rejected')",
            timeout=30000)
        tamper = (await page.locator('#tamperStatus').inner_text()).strip()
        screenshots['audit-altered'] = folder / 'audit-altered.png'
        await page.screenshot(path=str(screenshots['audit-altered']))
        checks.append({'action': 'altered-report control', 'result': tamper})

        await context.close()
        await browser.close()
        if page_errors:
            raise RuntimeError('Browser page errors: ' + ' | '.join(page_errors))
        return checks, screenshots, audit_status, tamper


def synthesize_voice(path):
    safe_text = NARRATION.replace('’', "'").replace("'", "''")
    safe_path = str(path).replace("'", "''")
    command = f"""
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SelectVoice('Microsoft Zira Desktop')
$voice.Rate = -1
$voice.Volume = 100
$voice.SetOutputToWaveFile('{safe_path}')
$voice.Speak('{safe_text}')
$voice.Dispose()
"""
    run(['powershell', '-NoProfile', '-Command', command], capture_output=True, text=True)


def write_music(path, duration=54.0, sample_rate=48000):
    sample_count = int(duration * sample_rate)
    time = np.arange(sample_count, dtype=np.float64) / sample_rate
    progression = [(130.81, 164.81, 196.00, 246.94), (110.00, 130.81, 164.81, 196.00),
                  (87.31, 110.00, 130.81, 164.81), (98.00, 123.47, 146.83, 196.00)]
    signal = np.zeros(sample_count, dtype=np.float64)
    chord_seconds = duration / len(progression)
    for index, chord in enumerate(progression):
        mask = (time >= index * chord_seconds) & (time < (index + 1) * chord_seconds)
        local = time[mask] - index * chord_seconds
        envelope = np.minimum(1.0, local / 1.3) * np.minimum(1.0, (chord_seconds - local) / 1.8)
        pad = sum(np.sin(2 * math.pi * frequency * local) for frequency in chord) / len(chord)
        signal[mask] += 0.075 * pad * envelope
    fade = np.minimum(1.0, time / 1.5) * np.minimum(1.0, (duration - time) / 2.0)
    signal = np.clip(signal * fade, -0.3, 0.3)
    pcm = (signal * 32767).astype('<i2')
    with wave.open(str(path), 'wb') as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(sample_rate)
        target.writeframes(pcm.tobytes())


def caption_for(scene, label):
    image = Image.open(scene).convert('RGB')
    canvas = Image.new('RGB', (WIDTH, HEIGHT), '#10201f')
    screen = image.resize((1440, 960), Image.Resampling.LANCZOS)
    x, y = 240, 60
    canvas.paste(screen, (x, y))
    draw = ImageDraw.Draw(canvas, 'RGBA')
    draw.rectangle((0, 0, WIDTH, 52), fill=(14, 29, 27, 255))
    draw.rectangle((0, 1020, WIDTH, HEIGHT), fill=(14, 29, 27, 255))
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 21)
        bold = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', 20)
    except OSError:
        font = ImageFont.load_default()
        bold = font
    draw.text((64, 14), 'RECUSAL  /  CONFLICT DOCKET', font=bold, fill='#dce8de')
    draw.text((WIDTH - 410, 15), 'STUDIONET  ·  WALLET-FREE', font=font, fill='#a7c1ae')
    draw.text((64, 1031), CAPTIONS[label], font=font, fill='#ffffff')
    draw.rounded_rectangle((x - 2, y - 2, x + 1442, y + 962), radius=14,
                           outline=(190, 206, 190, 180), width=2)
    return np.asarray(canvas)


def render_video(screenshots, voice_path, music_path, output_path, temp_folder):
    scene_map = [
        ('docket', 'docket', 8),
        ('clear-conflict', 'clear-conflict', 8),
        ('clear-no-conflict', 'clear-no-conflict', 8),
        ('boundary-23-months', 'boundary-23-months', 8),
        ('roster', 'roster', 8),
        ('audit-pass', 'audit-pass', 8),
        ('audit-altered', 'audit-altered', 8),
    ]
    for key, label, _ in scene_map:
        if key not in screenshots:
            raise RuntimeError(f'Missing demo frame {key}; all requested live views must be captured.')
    frames_path = temp_folder / 'conflict-docket-silent.mp4'
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    process = subprocess.Popen([
        ffmpeg, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-vcodec', 'rawvideo',
        '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}', '-r', str(FPS), '-i', '-',
        '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
        str(frames_path),
    ], stdin=subprocess.PIPE)
    prior = None
    fade_frames = 12
    for key, label, seconds in scene_map:
        base = caption_for(screenshots[key], label)
        total = seconds * FPS
        for frame_index in range(total):
            if prior is None or frame_index >= fade_frames:
                frame = base
            else:
                alpha = (frame_index + 1) / fade_frames
                frame = np.clip(prior * (1 - alpha) + base * alpha, 0, 255).astype(np.uint8)
            process.stdin.write(frame.tobytes())
        prior = base
    process.stdin.close()
    if process.wait() != 0:
        raise RuntimeError('Local MP4 video encoding failed.')
    run([
        ffmpeg, '-y', '-loglevel', 'error', '-i', str(frames_path), '-i', str(voice_path),
        '-i', str(music_path), '-filter_complex',
        '[1:a]volume=1.0[voice];[2:a]volume=0.18[music];'
        '[voice][music]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.96[audio]',
        '-map', '0:v:0', '-map', '[audio]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
        '-t', '56', '-movflags', '+faststart', str(output_path),
    ], capture_output=True, text=True)
    import cv2
    capture = cv2.VideoCapture(str(output_path))
    frames = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = float(capture.get(cv2.CAP_PROP_FPS))
    capture.release()
    duration = frames / fps if fps else 0
    if not 45 <= duration <= 60 or output_path.stat().st_size < 100_000:
        raise RuntimeError(f'Demo render failed duration/size verification: {duration:.2f}s.')
    return {'durationSeconds': round(duration, 2), 'fps': fps, 'frames': frames,
        'bytes': output_path.stat().st_size, 'voice': 'Microsoft Zira Desktop via Windows SAPI',
        'music': 'Local synthesized low-volume instrumental bed'}


def start_frontend_server():
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT / 'frontend'))
    server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f'http://127.0.0.1:{server.server_port}'


async def main(base_url):
    manifest = json.loads(MANIFEST_PATH.read_text(encoding='utf-8'))
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    local_server = None
    if base_url in ('auto', 'local'):
        local_server, base_url = start_frontend_server()
    try:
        with tempfile.TemporaryDirectory(prefix='recusal-docket-demo-') as temporary:
            folder = Path(temporary)
            checks, screenshots, audit_status, tamper = await capture(base_url, folder, manifest)
            voice_path = folder / 'narration.wav'
            music_path = folder / 'music.wav'
            synthesize_voice(voice_path)
            write_music(music_path, duration=56.0)
            video = render_video(screenshots, voice_path, music_path, OUTPUT_PATH, folder)
    finally:
        if local_server:
            local_server.shutdown()
            local_server.server_close()
    report = {'network': manifest['network'], 'viewport': '1440x960', 'checks': checks,
        'audit': audit_status, 'tamper': tamper, 'demo': {'path': 'docs/submission/conflict-docket-demo.mp4', **video}}
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Click-test the live docket and render its narrated demo.')
    parser.add_argument('--base-url', default='auto',
                        help='remote site URL, or auto/local to serve the current frontend in-process')
    asyncio.run(main(parser.parse_args().base_url))

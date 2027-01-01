"""Read-only public booking page check. No sign-in, form entry or reservation."""
import os
import re
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, TimeoutError as BrowserTimeout

url = 'https://calendly.com/aimemeradar/investor-meeting'


def inspect(page):
    response = page.goto(url, wait_until='domcontentloaded', timeout=25000)
    if not response or response.status != 200:
        return 'http_error'
    days = page.locator('button[data-testid="calendar-day"]:enabled:not([aria-disabled="true"]), '
                        'button[aria-label*="times available" i]:enabled:not([aria-disabled="true"])')
    try:
        days.first.wait_for(timeout=15000)
    except BrowserTimeout:
        pass
    final = urlsplit(page.url)
    if (final.scheme, final.netloc, final.path.rstrip('/')) != ('https', 'calendly.com', '/aimemeradar/investor-meeting'):
        return 'redirect'
    body = page.locator('body').inner_text().lower()
    if re.search(r'not found|does not exist|not accepting|no longer available|disabled this', body):
        return 'inactive'
    if re.search(r'captcha|verify you are human|just a moment|security check', body):
        return 'challenge'
    if not days.first.is_visible():
        return 'no_dates' if 'select a date' in body or 'no times' in body else 'no_calendar'
    if not re.search(r'investor|ai meme radar|aimemeradar', body):
        return 'identity_unconfirmed'
    return 'available'


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    result = inspect(browser.new_page(locale='en-US'))
    browser.close()
    print('Public Calendly check', result)
    if os.getenv('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            print('result='+result, file=output)
    if result != 'available':
        raise SystemExit(1)

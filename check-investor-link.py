"""Read-only public booking page check. No sign-in, form entry or reservation."""
import re
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

url = 'https://calendly.com/aimemeradar/investor-meeting'
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(locale='en-US')
    response = page.goto(url, wait_until='domcontentloaded', timeout=25000)
    if not response or response.status != 200:
        raise RuntimeError('Scheduling page inaccessible')
    page.get_by_text(re.compile(r'Investor Meeting', re.I)).first.wait_for(timeout=15000)
    page.locator('button[data-testid="calendar-day"]:enabled:not([aria-disabled="true"]), button[aria-label*="Times available" i]:enabled:not([aria-disabled="true"])').first.wait_for(timeout=12000)
    final = urlsplit(page.url)
    if (final.scheme, final.netloc, final.path.rstrip('/')) != ('https', 'calendly.com', '/aimemeradar/investor-meeting'):
        raise RuntimeError('Unexpected scheduling destination')
    browser.close()

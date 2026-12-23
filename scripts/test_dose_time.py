"""Run with Python Playwright and Chromium against a local Vite dev or preview server.

    python scripts/test_dose_time.py http://127.0.0.1:3000/
"""

import sys
from playwright.sync_api import expect, sync_playwright


def check_times(browser, url, mobile):
    context = browser.new_context(
        locale="zh-CN", timezone_id="Asia/Shanghai", service_workers="block",
        viewport={"width": 390, "height": 844} if mobile else {"width": 1366, "height": 850},
        is_mobile=mobile, has_touch=mobile,
    )
    page = context.new_page()
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    page.clock.set_fixed_time("2026-03-16T00:15:00Z")  # 08:15 in Shanghai
    page.goto(url)
    page.evaluate("""() => {
        const item = {id: 'one', route: 'oral', ester: 'E2', doseMG: 1, extras: {}}
        const now = Date.now()
        localStorage.setItem('hrt-protocols', JSON.stringify([{
            id: 'demo', name: 'TEST', createdAt: now, updatedAt: now,
            items: [item, {...item, id: 'two', ester: 'EV'}]
        }]))
        localStorage.setItem('hrt-events', JSON.stringify([{...item, timeH: now / 3600000}]))
    }""")
    page.reload()
    picker = page.locator(".glass-picker")
    confirm = picker.get_by_text("确定", exact=True)
    protocol_time = page.get_by_role("button", name="给药时间")
    dose_time = page.locator("label").filter(has_text="给药时间").locator("+ div")
    save = page.get_by_role("button", name="保存", exact=True)

    def turn(column, rows=1):
        reel = picker.locator(f"[data-reel={column}]")
        box = reel.bounding_box()
        position = {"x": box["width"] / 2, "y": box["height"] / 2 + 40 * rows}
        (reel.tap if mobile else reel.click)(position=position)

    def check_saved(times):
        page.wait_for_function("""expected => JSON.parse(localStorage['hrt-events']).map(
            e => new Date(e.timeH * 3600000).toISOString().slice(0, 16)
        ).sort().join() === expected""", arg=",".join(sorted(times)), timeout=5000)
        page.reload()
        page.get_by_role("button", name="记录", exact=True).click()
        expect(page.get_by_text("09:16", exact=True)).to_have_count(2)

    # Confirm during the animation, then reopen and cancel a further change.
    page.get_by_role("button", name="方案", exact=True).click()
    page.get_by_role("button", name="按方案记录").click()
    protocol_time.click()
    turn("day", -1)
    turn("hour")
    turn("minute")
    confirm.click()
    expect(protocol_time).to_contain_text("09:16")
    protocol_time.click()
    turn("minute")
    picker.get_by_text("取消", exact=True).click()
    page.get_by_role("button", name="按此记录").click()
    times = ["2026-03-16T00:15", "2026-03-15T01:16", "2026-03-15T01:16"]
    check_saved(times)

    # Both columns must survive settling. Then confirm a single turn immediately.
    page.get_by_text("08:15", exact=True).last.click()
    dose_time.click()
    turn("hour")
    turn("minute")
    expect(picker.locator("[data-reel=minute] input")).to_have_value("16")
    expect(picker.locator("[data-reel=hour] input")).to_have_value("09")
    confirm.click()
    dose_time.click()
    turn("minute")
    confirm.click()
    expect(dose_time).to_contain_text("09:17")
    save.click()
    times[0] = "2026-03-16T01:17"
    check_saved(times)

    page.get_by_role("button", name="新增用药记录").click()
    dose_time.click()
    turn("minute", -1)
    confirm.click()
    page.locator("input[type=number]").first.fill("1")
    save.click()
    times.append("2026-03-16T00:14")
    check_saved(times)

    page.locator("section button").first.click()
    page.get_by_text("TEST (2)", exact=True).last.click()
    protocol_time.click()
    turn("hour", -1)
    turn("minute", -1)
    confirm.click()
    page.get_by_role("button", name="按此记录").click()
    check_saved(times + ["2026-03-15T23:14"] * 2)
    context.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        for mobile in (False, True):
            check_times(chromium, sys.argv[1].rstrip("/") + "/", mobile)
            print("Passed:", "touch" if mobile else "desktop")
        chromium.close()

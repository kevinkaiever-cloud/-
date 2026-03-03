"""
反检测工具 - 用于绕过常见反爬虫机制
"""
import random
from typing import Optional
from loguru import logger


STEALTH_JS = """
() => {
    // 覆盖 webdriver 属性
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });

    // 覆盖 plugins 长度
    Object.defineProperty(navigator, 'plugins', {
        get: () => [1, 2, 3, 4, 5],
    });

    // 覆盖 languages
    Object.defineProperty(navigator, 'languages', {
        get: () => ['zh-CN', 'zh', 'en-US', 'en'],
    });

    // 移除 HeadlessChrome 标识
    const originalQuery = window.navigator.permissions.query;
    window.navigator.permissions.query = (parameters) =>
        parameters.name === 'notifications'
            ? Promise.resolve({ state: Notification.permission })
            : originalQuery(parameters);

    // 伪造 chrome 对象
    window.chrome = { runtime: {} };

    // 覆盖平台信息
    Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });

    // Canvas fingerprint 随机化
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    const toDataURL = HTMLCanvasElement.prototype.toDataURL;
    const getImageData = CanvasRenderingContext2D.prototype.getImageData;

    HTMLCanvasElement.prototype.toBlob = function(...args) {
        return toBlob.apply(this, args);
    };

    HTMLCanvasElement.prototype.toDataURL = function(...args) {
        return toDataURL.apply(this, args);
    };

    CanvasRenderingContext2D.prototype.getImageData = function(...args) {
        return getImageData.apply(this, args);
    };
}
"""


def get_stealth_js() -> str:
    return STEALTH_JS


VIEWPORT_SIZES = [
    {"width": 1920, "height": 1080},
    {"width": 1366, "height": 768},
    {"width": 1440, "height": 900},
    {"width": 1536, "height": 864},
    {"width": 1600, "height": 900},
    {"width": 2560, "height": 1440},
]


def get_random_viewport() -> dict:
    return random.choice(VIEWPORT_SIZES)


TIMEZONE_IDS = [
    "Asia/Shanghai",
    "Asia/Chongqing",
    "Asia/Harbin",
    "Asia/Urumqi",
]


def get_random_timezone() -> str:
    return random.choice(TIMEZONE_IDS)


def get_playwright_context_options() -> dict:
    """获取 Playwright 浏览器上下文选项，用于规避检测"""
    viewport = get_random_viewport()
    return {
        "viewport": viewport,
        "user_agent": _get_realistic_ua(),
        "locale": "zh-CN",
        "timezone_id": get_random_timezone(),
        "permissions": ["geolocation"],
        "geolocation": {"longitude": 116.3, "latitude": 39.9},
        "color_scheme": "light",
        "extra_http_headers": {
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        },
    }


def _get_realistic_ua() -> str:
    agents = [
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:122.0) Gecko/20100101 Firefox/122.0",
    ]
    return random.choice(agents)


async def simulate_human_behavior(page):
    """模拟人类浏览行为"""
    try:
        await page.wait_for_timeout(random.randint(500, 1500))
        await page.mouse.move(
            random.randint(100, 800),
            random.randint(100, 600)
        )
        for _ in range(random.randint(1, 3)):
            await page.mouse.wheel(0, random.randint(100, 300))
            await page.wait_for_timeout(random.randint(300, 800))
    except Exception as e:
        logger.debug(f"模拟人类行为时出错: {e}")


def get_cookie_string(cookies: list) -> str:
    """将 cookie 列表转换为字符串"""
    return "; ".join([f"{c['name']}={c['value']}" for c in cookies])

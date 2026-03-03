"""
代理池管理
支持多种代理获取方式：
1. 本地代理列表
2. 从代理API获取
3. 免费代理抓取
"""
import random
import time
from typing import Optional
import requests
from loguru import logger

from configs.settings import PROXY_ENABLED, PROXY_POOL_URL, PROXY_LIST


class ProxyPool:
    def __init__(self):
        self._proxies: list[str] = list(PROXY_LIST)
        self._bad_proxies: set[str] = set()
        self._last_fetch_time: float = 0
        self._fetch_interval: float = 300  # 5分钟刷新一次

    def get_proxy(self) -> Optional[str]:
        if not PROXY_ENABLED:
            return None

        if PROXY_POOL_URL and time.time() - self._last_fetch_time > self._fetch_interval:
            self._fetch_from_api()

        available = [p for p in self._proxies if p not in self._bad_proxies]
        if not available:
            logger.warning("代理池为空，将直接请求")
            self._bad_proxies.clear()
            return None

        return random.choice(available)

    def report_bad(self, proxy: str):
        if proxy:
            self._bad_proxies.add(proxy)
            logger.info(f"标记失效代理: {proxy}, 当前失效数: {len(self._bad_proxies)}")

    def report_good(self, proxy: str):
        self._bad_proxies.discard(proxy)

    def add_proxy(self, proxy: str):
        if proxy not in self._proxies:
            self._proxies.append(proxy)

    def add_proxies(self, proxies: list[str]):
        for p in proxies:
            self.add_proxy(p)

    def _fetch_from_api(self):
        if not PROXY_POOL_URL:
            return
        try:
            resp = requests.get(PROXY_POOL_URL, timeout=10)
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data, list):
                    new_proxies = data
                elif isinstance(data, dict) and "proxies" in data:
                    new_proxies = data["proxies"]
                else:
                    new_proxies = [resp.text.strip()]

                self.add_proxies(new_proxies)
                self._last_fetch_time = time.time()
                logger.info(f"从API获取到 {len(new_proxies)} 个代理")
        except Exception as e:
            logger.warning(f"从代理API获取代理失败: {e}")

    @property
    def size(self) -> int:
        return len(self._proxies) - len(self._bad_proxies)

    def __repr__(self):
        return f"ProxyPool(total={len(self._proxies)}, bad={len(self._bad_proxies)}, available={self.size})"


proxy_pool = ProxyPool()

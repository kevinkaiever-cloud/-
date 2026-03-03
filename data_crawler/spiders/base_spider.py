"""
爬虫基类 - 提供通用的请求/解析/存储逻辑
"""
import os
import json
import time
import random
from abc import ABC, abstractmethod
from typing import Optional
import requests
from loguru import logger

from utils.helpers import (
    get_headers, random_sleep, ensure_dir, get_timestamp,
    save_json_file, build_data_path
)
from utils.proxy_pool import proxy_pool
from utils.anti_detect import get_playwright_context_options, get_stealth_js
from configs.settings import REQUEST_TIMEOUT, RETRY_TIMES, RETRY_DELAY


class BaseSpider(ABC):
    """所有爬虫的基类"""

    name: str = "base"
    category: str = "default"

    def __init__(self):
        self.session = requests.Session()
        self.results: list[dict] = []
        self._request_count = 0
        self._error_count = 0
        self._start_time = time.time()

    def fetch(self, url: str, params: dict = None, headers: dict = None,
              method: str = "GET", data: dict = None, json_data: dict = None,
              allow_redirects: bool = True) -> Optional[requests.Response]:
        """带重试和代理支持的HTTP请求"""
        if headers is None:
            headers = get_headers(url)

        for attempt in range(RETRY_TIMES):
            proxy = proxy_pool.get_proxy()
            proxies = {"http": proxy, "https": proxy} if proxy else None

            try:
                self._request_count += 1
                if method.upper() == "GET":
                    resp = self.session.get(
                        url, params=params, headers=headers,
                        proxies=proxies, timeout=REQUEST_TIMEOUT,
                        allow_redirects=allow_redirects,
                    )
                else:
                    resp = self.session.post(
                        url, params=params, headers=headers, data=data,
                        json=json_data, proxies=proxies, timeout=REQUEST_TIMEOUT,
                        allow_redirects=allow_redirects,
                    )

                if resp.status_code == 200:
                    if proxy:
                        proxy_pool.report_good(proxy)
                    return resp
                elif resp.status_code == 403:
                    logger.warning(f"[{self.name}] 403 Forbidden: {url}")
                    if proxy:
                        proxy_pool.report_bad(proxy)
                elif resp.status_code == 429:
                    logger.warning(f"[{self.name}] 429 请求过于频繁，等待重试")
                    time.sleep(RETRY_DELAY * (attempt + 2))
                else:
                    logger.warning(f"[{self.name}] HTTP {resp.status_code}: {url}")

            except requests.exceptions.Timeout:
                logger.warning(f"[{self.name}] 请求超时 (尝试 {attempt + 1}/{RETRY_TIMES}): {url}")
            except requests.exceptions.ProxyError:
                logger.warning(f"[{self.name}] 代理错误: {proxy}")
                if proxy:
                    proxy_pool.report_bad(proxy)
            except requests.exceptions.ConnectionError as e:
                logger.warning(f"[{self.name}] 连接错误: {e}")
            except Exception as e:
                logger.error(f"[{self.name}] 请求异常: {e}")

            self._error_count += 1
            if attempt < RETRY_TIMES - 1:
                delay = RETRY_DELAY * (attempt + 1) + random.uniform(0, 1)
                time.sleep(delay)

        logger.error(f"[{self.name}] 请求失败（已重试{RETRY_TIMES}次）: {url}")
        return None

    def fetch_json(self, url: str, **kwargs) -> Optional[dict]:
        resp = self.fetch(url, **kwargs)
        if resp:
            try:
                return resp.json()
            except json.JSONDecodeError:
                logger.error(f"[{self.name}] JSON解析失败: {url}")
        return None

    def add_result(self, item: dict):
        self.results.append(item)

    def save_results(self, filename: str = None):
        if not self.results:
            logger.warning(f"[{self.name}] 没有数据可保存")
            return

        if filename is None:
            filename = f"{self.name}_{get_timestamp()}.json"

        filepath = build_data_path(self.category, filename)
        save_json_file(self.results, filepath)
        logger.info(f"[{self.name}] 保存了 {len(self.results)} 条数据至 {filepath}")

    def get_stats(self) -> dict:
        elapsed = time.time() - self._start_time
        return {
            "spider": self.name,
            "total_results": len(self.results),
            "total_requests": self._request_count,
            "errors": self._error_count,
            "elapsed_seconds": round(elapsed, 2),
        }

    def polite_delay(self, min_sec: float = 1.0, max_sec: float = 3.0):
        """礼貌延迟，避免对服务器造成过大压力"""
        random_sleep(min_sec, max_sec)

    @abstractmethod
    def run(self, **kwargs):
        """子类必须实现的运行方法"""
        raise NotImplementedError

    def __del__(self):
        try:
            self.session.close()
        except Exception:
            pass

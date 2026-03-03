"""
Scrapy 中间件 - User-Agent 轮换 & 代理轮换
"""
import random
from scrapy import signals
from scrapy.http import Request
from loguru import logger

from configs.settings import USER_AGENTS
from utils.proxy_pool import proxy_pool


class RandomUserAgentMiddleware:
    """随机 User-Agent 中间件"""

    def process_request(self, request: Request, spider):
        request.headers["User-Agent"] = random.choice(USER_AGENTS)


class ProxyMiddleware:
    """代理中间件"""

    def process_request(self, request: Request, spider):
        proxy = proxy_pool.get_proxy()
        if proxy:
            request.meta["proxy"] = proxy

    def process_exception(self, request: Request, exception, spider):
        proxy = request.meta.get("proxy")
        if proxy:
            proxy_pool.report_bad(proxy)
            new_proxy = proxy_pool.get_proxy()
            if new_proxy:
                request.meta["proxy"] = new_proxy
                return request
        return None

    def process_response(self, request: Request, response, spider):
        if response.status in (403, 429, 503):
            proxy = request.meta.get("proxy")
            if proxy:
                proxy_pool.report_bad(proxy)
                logger.warning(f"代理 {proxy} 返回 {response.status}，已标记为失效")
        return response


class RetryMiddleware:
    """增强重试中间件"""

    RETRY_CODES = {403, 429, 500, 502, 503, 504}

    def process_response(self, request: Request, response, spider):
        if response.status in self.RETRY_CODES:
            retries = request.meta.get("retry_count", 0)
            if retries < 3:
                request.meta["retry_count"] = retries + 1
                logger.info(f"重试 ({retries + 1}/3): {request.url}")
                return request.replace(dont_filter=True)
        return response

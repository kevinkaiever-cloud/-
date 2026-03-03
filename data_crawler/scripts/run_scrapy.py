#!/usr/bin/env python3
"""
运行 Scrapy 爬虫的辅助脚本
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from scrapy.crawler import CrawlerProcess
from scrapy.utils.project import get_project_settings


def run_scrapy_spider(spider_name: str = "gaokao_scrapy"):
    from spiders.scrapy_gaokao import GaokaoScrapySpider

    process = CrawlerProcess(GaokaoScrapySpider.custom_settings)
    process.crawl(GaokaoScrapySpider)
    process.start()


if __name__ == "__main__":
    spider = sys.argv[1] if len(sys.argv) > 1 else "gaokao_scrapy"
    run_scrapy_spider(spider)

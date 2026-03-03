#!/usr/bin/env python3
"""
快速测试脚本 - 验证各模块可正常导入和基础功能
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def test_imports():
    """测试所有模块导入"""
    print("测试模块导入...")

    from configs.settings import (
        YEARS, PROVINCES, PROVINCE_CODES,
        HOT_COMPANIES, HOT_JOB_TYPES
    )
    print(f"  配置: {len(YEARS)} 个年份, {len(PROVINCES)} 个省份, {len(HOT_COMPANIES)} 家企业")

    from utils.helpers import (
        get_random_ua, clean_text, safe_int, safe_float,
        parse_score, parse_rank, build_data_path
    )
    print(f"  工具函数: OK")

    from utils.anti_detect import get_stealth_js, get_random_viewport
    print(f"  反检测模块: OK")

    from utils.proxy_pool import proxy_pool
    print(f"  代理池: {proxy_pool}")

    from spiders.base_spider import BaseSpider
    print(f"  爬虫基类: OK")

    from spiders.gaokao_eol import GaokaoEolSpider
    from spiders.gaokao_zhiyuan import GaokaoZhiyuanSpider
    from spiders.gaokao_chsi import GaokaoChsiSpider
    print(f"  高考爬虫: EOL, 掌上高考, 阳光高考")

    from spiders.jobs_zhipin import JobsZhipinSpider
    from spiders.jobs_51job import Jobs51jobSpider
    from spiders.jobs_liepin import JobsLiepinSpider
    print(f"  招聘爬虫: BOSS直聘, 前程无忧, 猎聘")

    from pipelines.exporter import GaokaoExporter, JobExporter
    print(f"  数据导出: OK")

    print("\n所有模块导入成功!")


def test_helpers():
    """测试工具函数"""
    from utils.helpers import (
        clean_text, safe_int, safe_float, parse_score,
        parse_rank, get_random_ua, md5_hash
    )

    assert clean_text("  hello   world  ") == "hello world"
    assert safe_int("123") == 123
    assert safe_int("abc") == 0
    assert safe_float("3.14") == 3.14
    assert parse_score("567") == 567
    assert parse_score("abc") is None
    assert parse_rank("1,234") == 1234
    assert len(get_random_ua()) > 0
    assert len(md5_hash("test")) == 32

    print("工具函数测试通过!")


def test_spider_init():
    """测试爬虫初始化"""
    from spiders.gaokao_eol import GaokaoEolSpider
    spider = GaokaoEolSpider()
    assert spider.name == "gaokao_eol"
    assert spider.category == "gaokao"
    stats = spider.get_stats()
    assert stats["total_results"] == 0
    print("爬虫初始化测试通过!")


def test_exporter():
    """测试数据导出"""
    from pipelines.exporter import DataExporter

    exporter = DataExporter("test")
    test_data = [
        {"name": "清华大学", "score": 690, "province": "北京"},
        {"name": "北京大学", "score": 688, "province": "北京"},
    ]

    filepath = exporter.export_to_csv(test_data, "test_export.csv")
    if filepath and os.path.exists(filepath):
        print(f"CSV导出测试通过: {filepath}")
        os.remove(filepath)

    filepath = exporter.export_to_excel(test_data, "test_export.xlsx")
    if filepath and os.path.exists(filepath):
        print(f"Excel导出测试通过: {filepath}")
        os.remove(filepath)


if __name__ == "__main__":
    try:
        test_imports()
        print()
        test_helpers()
        print()
        test_spider_init()
        print()
        test_exporter()
        print("\n========== 全部测试通过! ==========")
    except Exception as e:
        print(f"\n测试失败: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

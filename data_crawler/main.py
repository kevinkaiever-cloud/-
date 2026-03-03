#!/usr/bin/env python3
"""
数据采集主程序
用于爬取中国高考录取招生数据和企业招聘信息

用法:
    python main.py --help
    python main.py gaokao --source eol --task schools
    python main.py gaokao --source zhiyuan --task score_lines --province 广东
    python main.py gaokao --source all --task all
    python main.py jobs --source 51job --task companies
    python main.py jobs --source zhipin --task all
    python main.py jobs --source all --task all
    python main.py all
    python main.py export --category gaokao
"""

import sys
import os
import argparse
import time
from loguru import logger

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from configs.settings import YEARS, DATA_DIR
from utils.helpers import ensure_dir, get_timestamp


def setup_logging(log_level: str = "INFO"):
    logger.remove()
    logger.add(sys.stderr, level=log_level, format=(
        "<green>{time:YYYY-MM-DD HH:mm:ss}</green> | "
        "<level>{level: <8}</level> | "
        "<cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan> | "
        "<level>{message}</level>"
    ))
    log_dir = os.path.join(DATA_DIR, "logs")
    ensure_dir(log_dir)
    logger.add(
        os.path.join(log_dir, f"crawler_{get_timestamp()}.log"),
        level="DEBUG",
        rotation="50 MB",
    )


def run_gaokao(args):
    """运行高考数据爬虫"""
    from pipelines.exporter import GaokaoExporter

    sources = args.source.split(",") if args.source != "all" else ["eol", "zhiyuan", "chsi"]
    years = list(range(args.year_start, args.year_end + 1)) if args.year_start else YEARS
    all_results = []

    for source in sources:
        source = source.strip()
        try:
            if source == "eol":
                from spiders.gaokao_eol import GaokaoEolSpider
                spider = GaokaoEolSpider()
                spider.run(
                    task=args.task, province=args.province,
                    years=years, max_schools=args.max_schools,
                )
                all_results.extend(spider.results)

            elif source == "zhiyuan":
                from spiders.gaokao_zhiyuan import GaokaoZhiyuanSpider
                spider = GaokaoZhiyuanSpider()
                spider.run(
                    task=args.task, province=args.province,
                    years=years, max_schools=args.max_schools,
                )
                all_results.extend(spider.results)

            elif source == "chsi":
                from spiders.gaokao_chsi import GaokaoChsiSpider
                spider = GaokaoChsiSpider()
                spider.run(
                    task=args.task, max_schools=args.max_schools,
                )
                all_results.extend(spider.results)

            else:
                logger.warning(f"未知的数据源: {source}")

        except Exception as e:
            logger.error(f"爬虫 {source} 执行失败: {e}", exc_info=True)

    if all_results and args.export:
        exporter = GaokaoExporter()
        exporter.export_all(all_results)

    logger.info(f"高考数据采集完成，共获取 {len(all_results)} 条数据")
    return all_results


def run_jobs(args):
    """运行招聘数据爬虫"""
    from pipelines.exporter import JobExporter

    sources = args.source.split(",") if args.source != "all" else ["51job", "liepin", "zhipin"]
    companies = args.companies.split(",") if args.companies else None
    job_types = args.job_types.split(",") if args.job_types else None
    all_results = []

    for source in sources:
        source = source.strip()
        try:
            if source == "51job":
                from spiders.jobs_51job import Jobs51jobSpider
                spider = Jobs51jobSpider()
                spider.run(
                    task=args.task, companies=companies,
                    job_types=job_types, max_pages=args.max_pages,
                )
                all_results.extend(spider.results)

            elif source == "liepin":
                from spiders.jobs_liepin import JobsLiepinSpider
                spider = JobsLiepinSpider()
                spider.run(
                    task=args.task, companies=companies,
                    job_types=job_types, max_pages=args.max_pages,
                )
                all_results.extend(spider.results)

            elif source == "zhipin":
                from spiders.jobs_zhipin import JobsZhipinSpider
                spider = JobsZhipinSpider()
                spider.run(
                    task=args.task, companies=companies,
                    job_types=job_types, max_pages=args.max_pages,
                )
                all_results.extend(spider.results)

            else:
                logger.warning(f"未知的数据源: {source}")

        except Exception as e:
            logger.error(f"爬虫 {source} 执行失败: {e}", exc_info=True)

    if all_results and args.export:
        exporter = JobExporter()
        exporter.export_all(all_results)

    logger.info(f"招聘数据采集完成，共获取 {len(all_results)} 条数据")
    return all_results


def run_export(args):
    """导出已有JSON数据为CSV/Excel"""
    import glob
    from pipelines.exporter import GaokaoExporter, JobExporter

    category = args.category
    data_path = os.path.join(DATA_DIR, category)

    if not os.path.exists(data_path):
        logger.error(f"数据目录不存在: {data_path}")
        return

    json_files = glob.glob(os.path.join(data_path, "*.json"))
    if not json_files:
        logger.warning(f"在 {data_path} 中未找到JSON文件")
        return

    all_data = []
    for jf in json_files:
        try:
            import json
            with open(jf, 'r', encoding='utf-8') as f:
                data = json.load(f)
                if isinstance(data, list):
                    all_data.extend(data)
                    logger.info(f"加载: {jf} ({len(data)} 条)")
        except Exception as e:
            logger.warning(f"加载失败: {jf}, {e}")

    if not all_data:
        logger.warning("没有可导出的数据")
        return

    if category == "gaokao":
        exporter = GaokaoExporter()
        exporter.export_all(all_data)
    elif category == "jobs":
        exporter = JobExporter()
        exporter.export_all(all_data)
    else:
        from pipelines.exporter import DataExporter
        exporter = DataExporter(category)
        exporter.auto_export(all_data, f"{category}_all")

    logger.info(f"数据导出完成")


def run_all(args):
    """执行全部采集任务"""
    logger.info("=" * 60)
    logger.info("开始执行全部数据采集任务")
    logger.info("=" * 60)

    args.source = "all"
    args.task = "all"
    args.export = True

    logger.info("\n>>> 第1步: 采集高考数据")
    args.province = ""
    args.year_start = None
    args.year_end = 2025
    args.max_schools = 50
    run_gaokao(args)

    logger.info("\n>>> 第2步: 采集招聘数据")
    args.companies = ""
    args.job_types = ""
    args.max_pages = 3
    run_jobs(args)

    logger.info("=" * 60)
    logger.info("全部数据采集任务完成！")
    logger.info(f"数据目录: {DATA_DIR}")
    logger.info("=" * 60)


def main():
    parser = argparse.ArgumentParser(
        description="高考数据 & 招聘数据采集工具",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  %(prog)s gaokao --source eol --task schools
  %(prog)s gaokao --source zhiyuan --task score_lines --province 广东 --year-start 2020
  %(prog)s gaokao --source all --task all
  %(prog)s jobs --source 51job --task companies --companies "华为,腾讯,字节跳动"
  %(prog)s jobs --source all --task all
  %(prog)s all
  %(prog)s export --category gaokao
        """
    )
    parser.add_argument("--log-level", default="INFO", choices=["DEBUG", "INFO", "WARNING", "ERROR"])

    subparsers = parser.add_subparsers(dest="command", help="命令")

    # gaokao 子命令
    gaokao_parser = subparsers.add_parser("gaokao", help="爬取高考数据")
    gaokao_parser.add_argument("--source", default="eol",
                                help="数据源: eol, zhiyuan, chsi, all")
    gaokao_parser.add_argument("--task", default="all",
                                help="任务: schools, province_lines, school_scores, rankings, plans, segments, all")
    gaokao_parser.add_argument("--province", default="", help="指定省份")
    gaokao_parser.add_argument("--year-start", type=int, default=None, help="起始年份")
    gaokao_parser.add_argument("--year-end", type=int, default=2025, help="结束年份")
    gaokao_parser.add_argument("--max-schools", type=int, default=50, help="最大院校数")
    gaokao_parser.add_argument("--export", action="store_true", default=True,
                                help="自动导出为CSV/Excel")

    # jobs 子命令
    jobs_parser = subparsers.add_parser("jobs", help="爬取招聘数据")
    jobs_parser.add_argument("--source", default="51job",
                              help="数据源: 51job, liepin, zhipin, all")
    jobs_parser.add_argument("--task", default="all",
                              help="任务: companies, job_types, all")
    jobs_parser.add_argument("--companies", default="",
                              help="指定企业（逗号分隔）")
    jobs_parser.add_argument("--job-types", default="",
                              help="指定职位类型（逗号分隔）")
    jobs_parser.add_argument("--max-pages", type=int, default=3, help="每个搜索最大页数")
    jobs_parser.add_argument("--export", action="store_true", default=True,
                              help="自动导出为CSV/Excel")

    # all 子命令
    subparsers.add_parser("all", help="执行全部采集任务")

    # export 子命令
    export_parser = subparsers.add_parser("export", help="导出已有数据")
    export_parser.add_argument("--category", required=True,
                                help="数据类别: gaokao, jobs")

    args = parser.parse_args()
    setup_logging(args.log_level)

    if not args.command:
        parser.print_help()
        return

    start = time.time()
    logger.info(f"开始执行命令: {args.command}")

    if args.command == "gaokao":
        run_gaokao(args)
    elif args.command == "jobs":
        run_jobs(args)
    elif args.command == "all":
        run_all(args)
    elif args.command == "export":
        run_export(args)

    elapsed = time.time() - start
    logger.info(f"命令 '{args.command}' 执行完毕，耗时 {elapsed:.1f} 秒")


if __name__ == "__main__":
    main()

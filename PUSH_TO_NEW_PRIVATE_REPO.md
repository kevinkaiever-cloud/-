# 推送到 GitHub 新建私有仓库

当前所有改动已提交到本地（提交信息：`feat: 完整自用版 - 知识库+雨霖提示词+后台+追问修复`）。

## 一、在 GitHub 上新建私有仓库

1. 打开 https://github.com/new  
2. **Repository name**：例如 `qimen-web` 或 `qimen-web-private`（自定）  
3. **Description**：可选，如「奇门遁甲·宗师排盘 完整自用版」  
4. 选择 **Private（私有）**  
5. **不要**勾选 “Add a README file” / “Add .gitignore”（保持空仓库）  
6. 点击 **Create repository**

## 二、把本地仓库推送到新仓库

在 GitHub 创建好后，页面上会显示类似：

```text
…or push an existing repository from the command line
git remote add origin https://github.com/你的用户名/仓库名.git
git branch -M main
git push -u origin main
```

在你本机**项目目录**下执行（把 `你的用户名` 和 `仓库名` 换成实际值）：

```powershell
cd C:\Users\Administrator\.openclaw\workspace\qimen-web

# 若当前 origin 是别的仓库，先删掉再加新的
git remote remove origin

# 添加你的新私有仓库（替换为你的 GitHub 用户名和仓库名）
git remote add origin https://github.com/你的用户名/仓库名.git

# 推送到 main
git push -u origin main
```

推送时如要求登录，按提示在浏览器或命令行完成 GitHub 认证即可。

## 三、可选：用 GitHub CLI 建仓并推送

若已安装 [GitHub CLI](https://cli.github.com/)（`gh`）：

```powershell
cd C:\Users\Administrator\.openclaw\workspace\qimen-web
gh repo create 仓库名 --private --source=. --remote=origin --push
```

（把 `仓库名` 换成你想要的名称。）

## 四、日后改进流程

之后改代码后，提交并推送：

```powershell
cd C:\Users\Administrator\.openclaw\workspace\qimen-web
git add -A
git commit -m "你的提交说明"
git push
```

---

**说明**：`.env`、`node_modules/`、`data/`、`*.db` 已写在 `.gitignore` 里，不会被提交，敏感信息和本地数据库不会进仓库。

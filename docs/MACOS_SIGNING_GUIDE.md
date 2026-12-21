# macOS 签名、公证与发版操作指南

本指南帮助你为「时序 (TimeFlow)」配置企业 Apple Developer ID 签名与苹果公证（Notarization）。配置完成后：
- macOS 用户下载 `.dmg` 安装后直接运行，**不会触发“无法验证开发者 / 已损坏”警告**；
- macOS 与 Windows 双端均支持 **应用内静默检测、实时下载进度条、一键重启原地更新**；
- 每次推送 `v*` 标签，GitHub Actions 全自动完成构建、签名、公证与发布。

---

## 一、前提条件

- 已开通企业（Organization）或个人 **Apple Developer Program（688 元/年）**。
- 拥有一台 macOS 电脑用于初次生成并导出 `.p12` 证书（后续全部由 GitHub Actions 自动完成，不再依赖本地 Mac）。

---

## 二、生成并导出 Developer ID Application 证书（`.p12`）

### 1. 在 Mac 上生成证书签名请求（CSR）
1. 打开系统自带的 **钥匙串访问（Keychain Access）**。
2. 顶部菜单栏点击：**钥匙串访问 → 证书助理 → 从证书颁发机构请求证书...**。
3. 填写：
   - **用户电子邮件地址**：填写你的开发者邮箱
   - **常用名称**：例如 `TimeFlow Release`
   - **CA 电子邮件地址**：留空
   - **请求是**：勾选 **存储到磁盘**
4. 点击「继续」，保存为 `CertificateSigningRequest.certSigningRequest`。

### 2. 在 Apple Developer 后台签发证书
1. 登录 [Apple Developer Certificates](https://developer.apple.com/account/resources/certificates/list)。
2. 点击左上角 **`+`** 创建新证书。
3. 在 Software 区域选择 **`Developer ID Application`**（注意：用于 Mac App Store 以外的桌面分发，**不要**选错成 `Apple Distribution` 或 `Mac App Distribution`）。
4. 点击「Continue」，上传刚才保存的 `.certSigningRequest` 文件，点击「Continue」生成证书。
5. 点击「Download」下载 `.cer` 文件（如 `developerID_application.cer`）。

### 3. 导出为 `.p12` 并转为 Base64
1. 双击下载的 `.cer` 文件，将其导入「钥匙串访问」的 **登录（login）** 钥匙串。
2. 在「钥匙串访问」左侧选择 **登录** → 顶部切到 **我的证书**，找到：
   `Developer ID Application: 大连未来筑造科技有限公司 (XXXXXXXXXX)`
3. 点击左侧小箭头展开，确认其下方包含一条 **专用密钥**。
4. 右键点击该证书 → **导出 "Developer ID Application: ..."** → 格式选择 **个人信息交换 (.p12)**，命名为 `developer_id.p12`。
5. 为 `.p12` 设置一个强密码（记下它，后面用作 `CSC_KEY_PASSWORD`）。
6. 打开终端，把 `.p12` 转成 Base64 并复制到剪贴板（切勿把 `.p12` 提交到 Git 仓库！）：

```bash
base64 -i ~/Desktop/developer_id.p12 | pbcopy
```

---

## 三、创建 App Store Connect API Key（用于自动公证）

使用 App Store Connect API Key 进行苹果公证（`notarytool`）是苹果官方推荐方式，**不会因为双重认证（2FA）过期**，最适合企业账号与 CI 自动化。

1. 登录 [App Store Connect → 用户和访问 → 集成 → App Store Connect API](https://appstoreconnect.apple.com/access/integrations/api)。
2. 在 **团队密钥（Team Keys）** 面板点击 **`+`** 生成新密钥：
   - **名称**：`TimeFlow-Notarize`
   - **访问权限**：选择 **开发者（Developer）**（或 App Manager）
3. 点击「生成」后，**立即下载 `.p8` 密钥文件**（苹果只允许下载一次，请妥善备份到密码管理器）。
4. 在当前页面记下两个编号：
   - **Issuer ID**（页面顶部的 UUID，形如 `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`）
   - **密钥 ID（Key ID）**（刚创建密钥那一行对应的 10 位字符串，如 `ABC123DEF4`）
5. 在终端将 `.p8` 文件转为 Base64 并复制：

```bash
base64 -i ~/Downloads/AuthKey_ABC123DEF4.p8 | pbcopy
```

---

## 四、在 GitHub 仓库配置 Secrets

打开仓库设置页面：  
`https://github.com/future-forging/timeflow/settings/secrets/actions`

点击 **New repository secret**，依次添加以下 **5 个 Secrets**：

| Secret 名称 | 填写内容 |
| --- | --- |
| `CSC_LINK` | 第二步导出的 `.p12` 文件的 Base64 字符串 |
| `CSC_KEY_PASSWORD` | 导出 `.p12` 时设置的密码 |
| `APPLE_API_KEY_BASE64` | 第三步下载的 `.p8` 文件的 Base64 字符串 |
| `APPLE_API_KEY_ID` | App Store Connect 页面上的 10 位 Key ID |
| `APPLE_API_ISSUER` | App Store Connect 页面顶部的 Issuer ID |

> **说明**：如果尚未配置上述 Secrets，`.github/workflows/release.yml` 会自动降级为无签名构建，不影响正常发版测试；一旦填好 Secrets，下一次推 tag 会自动开启签名 + 公证。

---

## 五、发版流程（每次更新只需 3 步）

1. 更新版本号与更新说明：
   - 修改 `package.json` 中的 `"version"`（例如改为 `"1.1.0"`）
   - 更新根目录的 `RELEASE_NOTES.md`（这份说明会同时展示在 GitHub Releases、落地页与应用内更新弹窗中）
2. 提交代码并推送版本标签：
   ```bash
   git add package.json RELEASE_NOTES.md
   git commit -m "chore(release): v1.1.0"
   git tag v1.1.0
   git push origin main --tags
   ```
3. 等待 GitHub Actions 的 **Release** 流水线执行完毕（约 5~10 分钟，含 Apple 公证等待时间）：
   - macOS（arm64 & x64）、Windows、Linux 安装包和 `latest.yml` / `latest-mac.yml` 会自动发布到 GitHub Releases；
   - 落地页会自动读取最新 Release 版本与直链；
   - 已安装客户端（`>= v1.1.0`）会在下次启动或点击「检查更新」时收到更新提示并一键升级。

---

## 六、验证签名与公证是否生效

从 GitHub Releases 下载新打好的 `.dmg`，拖入 `/Applications` 后，在终端运行：

```bash
# 检查签名详情（应看到 Authority=Developer ID Application: 大连未来筑造科技有限公司）
codesign -dv --verbose=4 /Applications/时序.app

# 检查 Gatekeeper 公证状态（应返回 accepted 且 source=Notarized Developer ID）
spctl -a -vv /Applications/时序.app
```

---

## 七、GitHub Pages 落地页上线与绑定 `futureforging.cn`

仓库已内置 `.github/workflows/deploy-pages.yml`，推送 `website/` 目录变更到 `main` 分支即会自动部署。

1. 打开仓库 **Settings → Pages**：
   - **Build and deployment → Source** 选择 **`GitHub Actions`**。
2. 如需绑定子域名（例如 `timeflow.futureforging.cn`，或主域名 `futureforging.cn`）：
   - 在你的域名 DNS 服务商添加一条 `CNAME` 记录：
     - 主机记录：`timeflow`（若绑二级子域名）
     - 记录值：`future-forging.github.io`
   - 在 GitHub 仓库 **Settings → Pages → Custom domain** 填入 `timeflow.futureforging.cn` 并保存；
   - 等待几分钟 DNS 生效后勾选 **Enforce HTTPS**，GitHub 会自动签发并续期免费 SSL 证书。

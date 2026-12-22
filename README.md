# UNiNUS Greenhouse Rule Engine Card

![預覽](assets/preview.png)

UNiNUS 溫室規則引擎（`uninus_greenhouse_rule_engine`）的 Lovelace 管理卡片：
群組、規則鏈、門檻值、共用需求、紀錄、dry-run、匯出／匯入——沿用家族已驗證的
design-A 密集表格語言，零運行時依賴（esbuild 打包）。

- 元素：`uninus-greenhouse-rule-engine-card`（picker 型別：`custom:uninus-greenhouse-rule-engine-card`）
- 管理式卡片：設定在卡片上（entry 選擇），無視覺編輯器
- 配套整合：`uninus_greenhouse_rule_engine`（HACS）

## 卡片設定

| 鍵 |預設|說明|
|---|---|---|
| `entry_id` |（空＝第一個）|指定 integration config entry|
| `entity_detail_id` |`false`|全站預設：entity 名稱旁顯示 entity_id 附註（個人可用頁首開關覆寫）|
| `entity_detail_state` |`false`|全站預設：entity 名稱旁顯示即時狀態徽章（個人可用頁首開關覆寫）|

## 開發

```bash
npm install        # esbuild（僅開發期）
npm test           # node --test（model 層單元測試）
npm run build      # → uninus-greenhouse-rule-engine-card.js
```

版本 0.4.0 — Entity 辨識與顯示（2026-12-22 使用者定案）：規則中的
entity 改以 friendly name 顯示（entity_id 收在 tooltip），頁首「ID 附註」
「狀態徽章」兩個獨立開關（個人偏好存 localStorage，全站預設由卡片設定
entity_detail_id／entity_detail_state 決定）；entity 不存在時顯示 ID＋⚠。
感測器、動作目標、比較目標與總覽查詢欄新增 entity 選擇器——中文名稱或
entity_id 皆可搜尋（高亮比對）、領域過濾、即時狀態、鍵盤操作，輸入框
仍可手填。v0.3.0：M8 bridge 移除（自動匯入功能退休；已匯入群組保留為
一般群組）。v0.2.0：共用需求介面（總覽頁密集表格＋武裝／解除武裝按鈕）。
v0.1.0（M3）：五分頁管理 UI（總覽／規則鏈／門檻值／紀錄／說明）＋dry-run
＋匯出／匯入。
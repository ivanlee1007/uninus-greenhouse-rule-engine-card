# UNiNUS Greenhouse Rule Engine Card

![預覽](assets/preview.png)

UNiNUS 溫室規則引擎（`uninus_greenhouse_rule_engine`）的 Lovelace 管理卡片：
群組、規則鏈、門檻值、共用需求、紀錄、dry-run、匯出／匯入——沿用家族已驗證的
design-A 密集表格語言，零運行時依賴（esbuild 打包）。

- 元素：`uninus-greenhouse-rule-engine-card`（picker 型別：`custom:uninus-greenhouse-rule-engine-card`）
- 管理式卡片：設定在卡片上（entry 選擇），無視覺編輯器
- 配套整合：`uninus_greenhouse_rule_engine`（HACS）

## 開發

```bash
npm install        # esbuild（僅開發期）
npm test           # node --test（model 層單元測試）
npm run build      # → uninus-greenhouse-rule-engine-card.js
```

版本 0.2.0 — 共用需求介面：總覽頁以密集表格顯示共用需求聚合（成員持守、
ON／OFF、武裝、閘門）＋明示武裝／解除武裝按鈕（新需求預設未武裝；武裝＝
明示恢復、解除＝執行恰好結束一次）。前版：v0.1.0（M3）五分頁管理 UI
（總覽／規則鏈／門檻值／紀錄／說明）＋dry-run＋匯出／匯入。
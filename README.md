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

版本 0.9.3 — 自動儲存靜默化（2026-12-23）：自動儲存不再觸發全量重繪——
舊路徑储存成功後 _loadState()＋_render() 重建整個 shadow DOM，造成畫面閃爍、
欄位失焦、開中的規則編輯器收合、編輯到一半的內容跳掉。現在：儲存按鈕指標
targeted 更新（儲存 ●→儲存）＋_resyncQuiet 靜默重抓（同步後端指派 ID 防
entity churn）＋_openRule 重映射（編輯器 surviving _seq 重排）。全程不重建
DOM——焦點、捲動位置、編輯語境完整保留。手動儲存行為不變。測試 47 全綠。
版本 0.9.2 — 版權宣告＋版本資訊＋還原功能（2026-12-23）：頁尾版權宣告
（© 合一智聯科技 Uninus・版權所有，恒常可見）；說明頁新增「版本資訊」
（卡片版本＋引擎版本——引擎版本取後端 storage_health.engine_version，需後端
v0.6.2+）；資料頁新增「還原（從備份檔）」——選整機備份檔→核對摘要→輸入
RESTORE 確認→engine_restore 還原整機（覆蓋目前所有設定，打字確認防誤操作）。
測試 47 全綠。
版本 0.9.1 — 資料分頁備份區渲染修正（2026-12-23）：v0.9.0 收斂時漏刪
_renderBackupPanel 頂部的 v0.8 _backupOpen 守衛（_backupOpen 已移除 →
!undefined 短路 → 整個備份區不渲染）。修正＋實機驗證三功能。
版本 0.9.0 —「資料」分頁＋匯出解耦＋備份檔下載（2026-12-23）：新分頁收攏
匯出／匯入＋自動備份（工具列兩按鈕移除）；匯出範圍新增「僅門檻值」（只匯出
門檻值、group_ids=[]，門檻模式強制全部）；備份區新增「立即備份」＋
備份檔下載列表（WS backup_download→Blob）。自動儲存開關評估後留工具列
（編輯行為狀態、隨 edit 可見）。需後端 v0.6.0+（下載/立即備份）。
版本 0.8.1 — 備份面板讀值修正（2026-12-23）：v0.8.0 面板開表時用 config_entries
REST/WS 讀 options——但此 HA 版本兩個端點都不回傳 options→表單永遠
顯示預設值→（且空白儲存會靜默重置真實設定）。修正：開表改抓
storage_health（runtime live 讀 options，v0.5.0 即含四值）＋D5 保留改用
groups_list 的即時 actuation。實機驗證：非預設值開表顯示正確、空白儲存
不重置。測試 47 全綠。
版本 0.8.0 — 卡片備份設定面板（2026-12-23）：工具列新增「備份」按鈕→面板顯示
備份狀態（啟用/備份檔數/上次備份檔）＋設定（啟用/週期分鐘/保留組數/目錄），
儲存寫入與整合「設定」頁同一組 entry options（options flow 路徑，D5 開關保留）
——單一真相來源。需後端 v0.5.0+。測試 47 全綠。
版本 0.7.2 — 自動儲存補丁（2026-12-22）：v0.7.0 的排程掛在 _markDirty，但
輸入編輯走 noRerenderInput 閉包（保焦partial重渲染、直接設
_dirty）→繞過排程→打字從不觸發自動儲存（實機發現）。補：閉包內
加 _scheduleAutoSave（grep 確認這是唯一繞過點）。另：v0.7.1 修正 tooltip
簡體字＋bundle unicode 跳脫造成掃描假陰性（scan src 才 build 的流程修正）。
版本 0.7.0 — 自動儲存（2026-12-22）：工具列新增「自動儲存」開關（個人偏好存本瀏覽器，
卡片配置 auto_save 可設站點預設）。啟用後任何編輯重新計時 3 秒→靜置自動儲存
（驗證通過才存；錯誤時暫緩並顯示原因、不跳頁）。手動儲存/重載/切換
entry 會取消pending計時器。測試 47 全綠。
版本 0.6.1 — 儲存異常橫幅（2026-12-22）：對應後端 v0.4.3 升級安全鏈——載入後
抓取 storage_health；degraded 或存在異常列時，卡片頂部顯示紅色橫幅（跳過列
明細＋隔離副本路徑＋修復指引），不放破壞性捷徑按鈕（解凍需 WS storage_reset＋
confirm 令牌）。舊後端無此指令→橫幅自然不顯示（向後相容）。
版本 0.6.0 — 規則複製＋紀錄聚合顯示（2026-12-22）：(1) 規則列新增「複製」按鈕——
深拷貝為新規則（新 id／名稱「X（複製）」）並立即進入編輯狀態；儲存時 validation
擋下「內容完全相同」（除名稱／id 外之序列化內容）的兩筆規則——複製後必須修改才能存。
(2) 紀錄頁時間欄顯示 ×N 徽章（backend v0.4.1 聚合：300 秒內相同內容的重複紀錄
合併為一筆＋repeat_count）。測試 44→47 全綠。
版本 0.5.2 — 實機三缺陷修復（2026-12-22）：(1) 規則列動作欄：群組 action 顯示「▦ 群組別名」
（原本空白——只認 target）；(2) 群組 picker 定位：改於內容渲染後量測實際彈層高度——舊固定
POP_H 翻轉啟發式在錨點位於視窗下緣時把短彈層送到數百 px 上方；(3) 拖曳排序：
dragover 不再全量 re-render（DOM 重建摧毀被拖節點→Chrome 取消拖曳→drop 永不觸發），
改就地 drag-over 指示 class、dragend 清除。使用者實機回測發現並修復。
版本 0.5.1 — 實體／群組切換死路修復（2026-12-22）：點「群組」後 UI 模式原自 a.group 推導，
尚未選群組時 a.group 為空→切換停在「實體」、群組 picker 無可達（死路）。加 UI-only _tmode
欄位（儲存時忽略；自後端載入時自 group 推導、舊資料相容）。Phase E 實機驗證發現並修復。
版本 0.5.0 — 實體群組（entity groups，2026-12-22）：新增「實體群組」分頁——把數個 entity 定義成
具名群組（別名｜成員數｜成員 pills｜引用規則｜操作），內聯編輯＋multi-picker 選成員；action 目標加
「實體／群組」切換（互斥、群組 pill 顯示別名＋成員數徽章＋前 3 成員預覽），選群組時引擎展開逐成員
驅動。儲存順序 entity_group_save→thresholds→group_delete→entity_group_delete→group_save（規則引用
驗證在群組存在後才跑）；group_in_use／unknown_entity_group 錯誤顯示友好清單；紀錄顯示 n/N 與逐成員
回授標記（⚠＝已執行但未確認）；總覽查詢加「經群組」參照；picker 支援多選模式。對應後端 v0.4.0+
（entity_groups 儲存 section＋WS 三命令）。
版本 0.4.2 — 淺色主題修正（2026-12-22）：選取窗列的 hover／鍵盤選取態背景與 chip 選取態
背景原為硬編碼深色（#22303c／#16222c），在淺色主題 HA 上形成深底深字、內容不可辨；
改為 theme-adaptive 的 color-mix 主色渲染（中性灰 rgba 後援）。
版本 0.4.1 — Entity Picker 對齊方案1定案（2026-12-22）：修復 v0.4.0 選取窗
未套用到樣式的缺陷（彈層掛在 shadowRoot、舊 CSS 選擇器誤帶 .rc 前綴）；
感測器／動作目標／比較目標欄位改為 pill 顯示（網域圖示＋名稱＋ID＋狀態
徽章＋✕ 清除），選取窗對齊已核準 mockup：搜尋名稱或 ID、帶數量的領域
chips、網域分組＋最近使用置頂、雙行列（名稱／等寬 ID）、狀態徽章、
「⌨ 手動輸入 entity_id」footer（Enter 確認、Esc 取消）。總覽查詢欄維持
文字輸入＋▾。v0.4.0：Entity 辨識與顯示——friendly name 顯示、ID 附註／狀態徽章獨立開關。
v0.3.0：M8 bridge 移除（自動匯入功能退休；已匯入群組保留為
一般群組）。v0.2.0：共用需求介面（總覽頁密集表格＋武裝／解除武裝按鈕）。
v0.1.0（M3）：五分頁管理 UI（總覽／規則鏈／門檻值／紀錄／說明）＋dry-run
＋匯出／匯入。
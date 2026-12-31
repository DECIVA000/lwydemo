# 壓力檢查、心導管與 3D 動畫的發布方式

照舊在編輯器預覽、按發布。網站每小時第 17 及 47 分以既有的公開唯讀端點檢查。只讀已發布的欄位，預覽和草稿不會成為患者版。讀者不用等 Google 連線。若資料不完整、版本衝突、過期、出現未登錄欄位、網址或標記，檢查會失敗，原站保留最後成功的版本。若要刻意清空原本有文字的欄位，先人工確認並在同一版更新來源檔。

需要提早同步時，到 [Education text](https://github.com/DECIVA000/lwydemo/actions/workflows/education-content.yml) 選 Run workflow，使用 main，選 sync。選 verify 只比對正式站。GitHub 排程可能延遲，公開庫長時間沒有活動時可能暫停。請注意 Actions 通知與 Pages 發布結果。瀏覽器和 CDN 可能短暫保留前版，已開啟的畫面不會中途換詞。

每次成功更新只提交 published.json、catheter.html 和 animation/index.html，兩個入口共用同一內容雜湊，嵌入播放器另由主頁傳送當前版本。兩頁與舊 URL 各自可獨立運作，未點開播放器時不下載模型。模型檔是原始 GLB 的 gzip 副本，沿用 animation/assets/ATTRIBUTION.txt。解碼不支援或下載失敗時改讀原始 GLB。章節 3 在模型未完成時暫停時間推進。

初次版本或手動維護可用 Node 22 以上，在專案根目錄執行下列命令。

```sh
node .github/education/render.mjs --build
node .github/education/render.mjs --check
node --test .github/education/check.test.mjs
```

要回復台詞，先把 Actions 變數 PAUSE_EDUCATION_SYNC 設為 true，git revert 對應同步 commit，一併復原兩個入口和來源。再在編輯器重新發布確認過的內容並恢復同步。要回復整個效能更新，可退回合併前的版本，保留舊的 JS 和原始模型。禁止把管理金鑰或試閱憑證寫進網站或 CI。

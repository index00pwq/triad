# Triad — 資産管理ウェブアプリ

スマホで使う単一ファイルのPWA。GitHub Pages で公開している。

- 公開URL: https://index00pwq.github.io/triad/
- ファイル構成: `index.html`（HTML + CSS + JS を全部内包・ビルドなし）/ `manifest.webmanifest` / `icon-180.png` / `icon-512.png`

---

## 絶対に守るルール

1. **個人情報をリポジトリに入れない**
   - ウォレットアドレス・保有枚数・積立額は、スマホの localStorage だけに保存する
   - コード・URL・コミットメッセージ・コメントに実値を書かない
   - `DEF` と `OTHER_DEF` の初期値は必ず空文字か `0`。**実際の保有枚数を初期値として埋めない**
   - コミット前に必ず確認：`0x` から始まる40桁、BTC/LTC/SOL/TRXのアドレス、小数4桁以上の枚数リテラル、APIキー
2. 単一ファイル構成を崩さない。npm・ビルドツール・外部JSライブラリを導入しない（フォントのみ Google Fonts）
3. `manifest.webmanifest` とアイコン2つは変更しない
4. 目標比率・積立ロジック・デザイン方針を勝手に変えない
5. 金色（gold / `#d4af37` 系）は使わない
6. APIキーが要るサービスには切り替えない（キーをコードに置けないため）

---

## 資産構成

### メイン3銘柄（`MAIN`）

| key | 表示 | CoinGecko id |
|---|---|---|
| `btc` | BTC | `bitcoin` |
| `eth` | ETH | `ethereum` |
| `link` | LINK | `chainlink` |

LINK は必ず `chainlink`（イーサリアム上のLINK本体）。ブリッジ版・ラップ版のidに変えない。

### その他（`OTHER_DEF`）

| 銘柄 | CoinGecko id | 枚数の取得元 |
|---|---|---|
| SOL | `solana` | `solAddr` から自動 |
| TRX | `tron` | `trxAddr` から自動（ステーク中の `frozenV2` も合算。凍結分は `C.bal.staked.TRX` に別途控える） |
| AAVE | `aave` | `ethAddr` から自動（ERC-20 `balanceOf`） |
| LTC | `litecoin` | `ltcAddr` から自動 |
| UNI | `uniswap` | `ethAddr` から自動（ERC-20 `balanceOf`） |
| AVAX | `avalanche-2` | `ethAddr` から自動（C-Chain、同じ0xアドレス） |
| NAORIS | `naoris` | 手入力のみ |

**保有枚数 = 自動取得した分 ＋ 手入力した分（足し算）。** 片方だけではない。取引所に置いている分や、自動では取れないステーキング中の分は、設定画面の手入力欄に入れると自動取得分に加算される。アドレスが未入力・形式不正なら手入力分だけになる。

SOL・TRX・LTC のアドレス欄は**カンマ区切りで複数入れられる**（`oAddrs()` が分割する）。ソラナのステーク用アカウントはここに足す。`ethAddr` は1つだけ（ETH・stLINK の取得が単一アドレス前提のため）。

### 目標比率（`S.target`）

BTC 30% / ETH 20% / LINK 40% / その他 10%

### 積立ロジック（`plan()`）

- **売らない。** 買い増しだけで比率を目標に寄せる
- 不足している BTC・ETH・LINK にだけ配分する
- **「その他」は積立の対象外**
- 1,000円単位で振り分ける

---

## データの持ち方

localStorage のキーは2つだけ。構造を変えるときは `migrate()` に移行処理を足す。キー名のバージョンは上げない（`migrate()` で吸収する）。

### `triad.v1` → `S`（ユーザー入力・設定）

```
ethAddr   イーサリアム（ETH・stLINK・AAVE・UNI・AVAX）
btcAddr   ビットコイン（カンマ/空白区切りで複数可）
solAddr   ソラナ
trxAddr   トロン
ltcAddr   ライトコイン
stakedEth     ステーク中ETH（手入力・Trust Nodes）
stakedSol     ステーク中SOL（手入力・Trust Wallet）。その他コインのSOL枚数に加算される
manual        {btc, eth, link} 自動で取れない分の手入力
others        その他コイン（手入力ぶんの枚数 q を持つ）
target        {btc:30, eth:20, link:40, other:10}
monthly       毎月の積立額
aprOverride   {eth, link, sol, trx} 年率の手動上書き
theme         'auto' | 'light' | 'dark'（既定は auto＝端末の設定に従う）
haptic        更新時に振動させるか（既定 true）
history       日次の記録（下記）
view, hmode, hdays   表示状態
```

### `history` の1件（日次・自動）

```
d      'YYYY-MM-DD'
total  その日の総資産（円）
r      {btc, eth, link, other} 比率
q      {btc, eth, link} 枚数
sl     その日の stLINK 残高（自分の実績年率の計算に使う）
at     記録した時刻
```

`refresh()` が成功するたびに当日分を upsert する。手動の保存ボタンはない。上限 `HKEEP`（400日）で古いものから捨てる。

### `triad.cache.v1` → `C`（取得結果のキャッシュ）

```
prices   CoinGecko の価格
bal      {eth, stlink, btc, other:{SOL,TRX,AAVE,LTC,UNI,AVAX}, staked:{TRX}}
apr      {eth, link, sol, trx, src}
t        各取得の最終時刻
```

`load()` は浅いマージなので、**`DEF` に実データを書くと新規の訪問者にだけ見える＝公開漏れになる**。

---

## 外部API（すべてキー不要・ブラウザから直接叩けることを確認済み）

| 用途 | エンドポイント |
|---|---|
| 価格（全銘柄・JPY/USD） | `api.coingecko.com/api/v3/simple/price` |
| ETH・stLINK・AAVE・UNI 残高 | Ethereum JSON-RPC（`ethereum-rpc.publicnode.com` → `eth.llamarpc.com` → `rpc.ankr.com/eth`） |
| AVAX 残高 | `api.avax.network/ext/bc/C/rpc`（`eth_getBalance`） |
| SOL 残高 | `solana-rpc.publicnode.com`（`getBalance`） |
| TRX 残高 | `api.trongrid.io/v1/accounts/{addr}`（`balance` + `frozenV2`、単位は sun＝1e6） |
| BTC 残高 | `mempool.space/api/address/{addr}` → 失敗時 `blockstream.info/api/address/{addr}` |
| LTC 残高 | `litecoinspace.org/api/address/{addr}`（mempool.space と同じ形） |
| ETH 年率 | `eth-api.lido.fi/v1/protocol/steth/apr/sma`（stETH の7日平均） |
| stLINK 年率 | `yields.llama.fi/pools` |
| SOL 年率 | `yields.llama.fi/pools`（Solanaのリキッドステーキングの中央値＝あくまで目安） |
| TRX 年率 | `api.trongrid.io/wallet/listwitnesses`（投票報酬から自前で計算） |

### 既知の落とし穴

- **Solana の公式公開RPC `api.mainnet-beta.solana.com` はブラウザから 403 を返す。** `solana-rpc.publicnode.com` を使うこと
- `rpc.ankr.com/avalanche` と `rpc.ankr.com/solana` はAPIキーが要る。`rpc.ankr.com/eth` だけはキー不要
- `apilist.tronscanapi.com` は CORS が通らない。TronGrid を使うこと
- **Solana のステーク分は `getBalance` に含まれない。** 別のステークアカウントにあるため。列挙には `getProgramAccounts` が要るが、キー不要のRPC（publicnode / mainnet-beta / onfinality / drpc）は全部これを塞いでいる。なのでステークアカウントのアドレスを `solAddr` にカンマ区切りで足すか、手入力欄に入れてもらう
- **CoinGecko の id は推測しない。** NAORIS は `naoris-protocol` ではなく `naoris`。間違っていても `simple/price` はエラーを返さず、そのキーを黙って省くだけなので価格0になって気づきにくい。id を変えるときは `migrate()` の `ALIAS` に旧idを登録して、保存済みの枚数を失わないこと
- **DefiLlama のプロジェクト名は変わる。** 以前は `stake.link` だったが現在は `stake.link-liquid`。完全一致で絞ると静かに壊れるので、前方一致（`/^stake\.link/i`）で見ること
- **SOLとTRXのネイティブステーキング年率は、どこも公開APIを出していない。** SOLは DefiLlama にあるSolanaのリキッドステーキング（JITOSOL・MSOL・INF・BSOL）の中央値で代用する。TRXは TronGrid の `listwitnesses` から `((128 + 8) × 28800 × 365) ÷ 上位127SRの得票合計 × 100` で計算する（128＝投票報酬、8＝ブロック報酬、28800＝1日のブロック数）。実際は投票先の還元率ぶん下がるので、画面にもその旨を出している
- **SOLのステーク分だけは `S.stakedSol` に手入力してもらい、その他コインのSOL枚数に足している。** ステークアカウントを列挙するAPIが使えないため（上の項目）。TRXは `frozenV2` で自動で取れるので手入力欄はない

---

## 実装の地図

```
fetchPrices()  CoinGecko から MAIN + S.others の価格
rpc()          Ethereum RPC（複数エンドポイントを順に試す）
fetchEth()     ethAddr から ETH残高 + stLINK残高
fetchBtc()     btcAddr（複数可）から BTC残高を合算
fetchOthers()  その他コインの残高。チェーンごとに分岐、1つでも失敗したら throw
fetchApr()     ETH・stLINK・SOL・TRX の年率。12時間キャッシュ
refresh()      上記をまとめて実行 → recordToday() → render()

fromRaw(raw, dec)  16進/数値の生残高を小数に（decimals対応）
VALID / oAddr / isAuto   チェーンごとのアドレス検証と、自動取得するかの判定
snapshot()     今の枚数・金額・比率を計算
plan()         積立の振り分け計算
recordToday()  その日の記録を upsert
dayChange()    前日比
ownApr()       自分のstLINK残高の増え方から年率を出す（下記）
detail(k, sn)  配分タブの行を開いたときの内訳（メイン3銘柄は取得元ごと、その他は銘柄ごと）
render*()      画面描画（renderTop / renderHome / renderPlan / renderStake / renderHist / renderSet）
migrate()      古い保存データの移行。起動時とバックアップ読み込み後に呼ぶ
applyTheme()   S.theme から data-theme と theme-color を決める
applyHaptic()  S.haptic から html.nohap を付け外しする
buzz(n) / tick()  振動（下記）
#ptr のブロック  引っ張って更新（touchstart / touchmove / touchend）
```

画面は5タブ：Assets `home` / Plan `plan` / Stake `stake` / Trend `hist` / Settings `set`

ステークタブは4つ：ETH（`S.stakedEth`・手入力）/ stLINK（`C.bal.stlink`・自動）/ SOL（`S.stakedSol`・手入力）/ TRX（`C.bal.staked.TRX`・自動）

Assetsタブの4行はタップで内訳が開く（開閉状態は `openRow`。保存しない）。
金額が長いと右の「目標 ○%」と重なるので、`.row .q` は折り返す指定にしてある（`white-space:normal`）。省略記号にすると金額が読めなくなるので戻さないこと。

### stLINK の年率（`ownApr()`）

1. `history` の `sl`（stLINK残高）を新しい方から遡る
2. 1日あたりの増加が 0〜+0.3% の範囲なら「利息で自然に増えた」とみなして続ける
3. 減った、または +0.3%/日を超えて増えた日は入出金とみなし、そこで打ち切る
4. その区間が **7日以上** あれば、複利の年率に換算して採用する
5. 7日に満たなければ DefiLlama の値を使う

手動上書き（`aprOverride`）があれば、それが最優先。

---

## デザイン方針

- 上品・エレガント。余白を広く、線は細く、装飾は足さない
- **金色は使わない**
- **ライトとダークを切り替えられる。** `S.theme` が `auto`（既定・端末の設定に従う）/ `light` / `dark`。ヘッダーの右から2番目のボタンで切り替える
  - 色は**全部** `:root` と `html[data-theme=dark]` の CSS変数にある。ここ以外に色を直書きしないこと（JSに色リテラルを書くと片方のテーマで読めなくなる）
  - 変数：`--bg` `--card` `--paper` `--soft` `--line` `--ink` `--mute` `--faint` `--glass` `--shadow` `--btc` `--eth` `--link` `--other` `--sol` `--trx` `--ok` `--warn`
  - `<head>` の先頭にある小さなインラインスクリプトが、CSSより前に `data-theme` を付けて初回のちらつきを防いでいる。消さないこと
  - `applyTheme()` が `<meta name="theme-color">` も書き換える
- 見出しは Cormorant Garamond、数字は Inter、日本語の本文は Noto Sans JP
- **画面のラベルは英字・控えめ**（Assets / Plan / Stake / Trend / Settings、カード見出しも Allocation・Monthly Plan など）。説明文と入力欄のラベルは日本語のまま
- スマホ前提。タップ領域は最低 44〜52px
- **更新は引っ張って更新（pull to refresh）。** いちばん上で下に引くと `#ptr` のピルが出て、64px 超えて離すと `refresh(true)` が走る。ヘッダーの更新ボタンはPCと支援技術のために残してある（`#refresh` の `disabled` を二重起動の防止にも使っている）

### 振動

**iPhoneのSafariには振動を鳴らす命令がない。** `navigator.vibrate` は未実装で、Appleも対応予定を出していない。
代わりに、iOSの**スイッチ部品（`<input type="checkbox" switch>`、Safari 17.4で追加）が指で踏まれると触覚フィードバックを出す**ことを利用している。方式は2つあり、iOSのバージョンで効くほうが変わる。

**【A】指で踏む（`[data-hap]` のオーバーレイ）— iOS 17.4以降ならこれが効く**

- `<input class="hapsw" id="hapSw" type="checkbox" switch>` を body に**常設**する。1×1・`opacity:0`・`pointer-events:none`・`z-index:-1`。
  いったん消すとWebKitがネイティブのスイッチを実体化してくれないことがあるので、**消さないこと**
- 本物のボタンの上に、透明な `<label class="hapovl" data-hap="…" for="hapSw">` を重ねる（`.hapwrap` が `position:relative` の親）
- 指がラベルを叩く → **信用されたクリック（isTrusted=true）**としてスイッチに届く → iOSが鳴らす
- ボタン本来の動きは、このラベルの `click` を拾って自分で呼ぶ。ラベルが前面なのでボタン自身はクリックされず、**二重には動かない**
- キーボードとVoiceOverはボタン本体に届くので、そちらも生きている（`#refresh` の click リスナーは残すこと）
- `S.haptic` がオフのときは `html.nohap` が付いて `[data-hap="refresh"]` のラベルだけ消える。するとタップは本物のボタンに届くので、更新は普通に動く

**【B】アプリから鳴らす（`tick()`）— iOS 26.4以前だけ**

- 常設の `<label id="hapTick" for="hapSw">` をプログラムから `.click()` する
- これは `isTrusted=false` になり、**WebKitが塞いだ iOS 26.5 以降では鳴らない**（WebKit bug 309082）
- 引っ張って更新のしきい値超えと、更新完了の合図はこちら。鳴らない端末では黙って何も起きないだけ

**共通**

- Androidは `navigator.vibrate` が使えるので最優先（`buzz()` の先頭）
- 鳴らすのは**ユーザーが自分で更新したときだけ**。`refresh(byUser)` の `byUser` が真のときに、成功なら1回、1つでも失敗していたら2回。起動時・復帰時・設定変更後の自動更新では鳴らさない
- 引っ張って更新で**しきい値（64px）を超えた瞬間にも1回**（「離していい」の合図）。超えている間は連打せず、戻すと再度鳴らせる
- 実際に鳴るかは端末でしか分からないので、設定の Haptics カードに**①指で試す（A方式）/ ②自動で試す（B方式）**を置いてある。どちらも `S.haptic` がオフでも鳴らす（確認用のため）
- 「できたら鳴る」おまけなので、**ここが失敗しても他の処理は絶対に止めないこと**

---

## 変更時のチェックリスト

1. アドレス・枚数・APIキーがコードに入っていないか grep した
2. `DEF` / `OTHER_DEF` の初期値が空か 0 になっている
3. `manifest.webmanifest` とアイコンを触っていない
4. `file://` で直接開かず、ローカルHTTPサーバで確認した（CORS の挙動が本番と変わるため）
5. ブラウザのコンソールにエラーが出ていない
6. localStorage が空の初期状態で、5タブすべてが壊れずに開く
7. 古い `triad.v1` が残っている状態でも `migrate()` が吸収する
8. 目標比率と積立ロジック（売らない・1,000円単位・その他は対象外）が変わっていない
9. **ライトとダークの両方**で見た（色を直書きしていないか）

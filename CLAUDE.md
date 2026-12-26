# Triad — 資産管理ウェブアプリ

スマホで使う単一ファイルのPWA。GitHub Pages で公開している。

- 公開URL: https://index00pwq.github.io/triad/
- ファイル構成: `index.html`（HTML + CSS + JS を全部内包・ビルドなし）/ `sw.js`（オフライン用のService Worker）/ `manifest.webmanifest` / `icon-180.png` / `icon-512.png`

---

## 絶対に守るルール

1. **個人情報をリポジトリに入れない**
   - ウォレットアドレス・保有枚数・積立額は、スマホの localStorage だけに保存する
   - コード・URL・コミットメッセージ・コメントに実値を書かない
   - `DEF` と `OTHER_DEF` の初期値は必ず空文字か `0`。**実際の保有枚数を初期値として埋めない**
   - コミット前に必ず確認：`0x` から始まる40桁、BTC/LTC/SOL/TRXのアドレス、小数4桁以上の枚数リテラル、APIキー
2. 単一ファイル構成を崩さない。npm・ビルドツール・外部JSライブラリを導入しない（フォントのみ Google Fonts）
   - 例外は `sw.js` だけ。Service Worker は仕様上インラインにできないため、別ファイルにせざるを得ない。これ以外にJSファイルを増やさない
3. `manifest.webmanifest` とアイコン2つは、ユーザーに頼まれない限り変更しない（アイコンは 2026-12-26 にユーザーの希望で作り直した）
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

**LINK の枚数 ＝ ウォレットの LINK（ステーク前・`C.bal.link`）＋ stLINK（`C.bal.stlink`）＋ 手入力。** `linkWal()` が前の2つを足す。以前は stLINK だけを数えていて、買ったばかりでまだステークしていない LINK が集計されていなかった。LINK を stLINK にしても合計は変わらない。Stake タブと `ownApr()` は stLINK だけを見る

### その他（`OTHER_DEF`）

| 銘柄 | CoinGecko id | 枚数の取得元 |
|---|---|---|
| SOL | `solana` | `solAddr` から自動（ステーク分も自動。`fetchSol()`） |
| TRX | `tron` | `trxAddr` から自動（ステーク中の `frozenV2` も合算。凍結分は `C.bal.staked.TRX` に別途控える） |
| AAVE | `aave` | `ethAddr` から自動（ERC-20 `balanceOf`） |
| LTC | `litecoin` | `ltcAddr` から自動 |
| UNI | `uniswap` | `ethAddr` から自動（ERC-20 `balanceOf`） |
| AVAX | `avalanche-2` | `ethAddr` から自動（C-Chain、同じ0xアドレス） |
| NAORIS | `naoris` | 手入力のみ |

**保有枚数 = 自動取得した分 ＋ 手入力した分（足し算）。** 片方だけではない。取引所に置いている分や、自動では取れないステーキング中の分は、設定画面の手入力欄に入れると自動取得分に加算される。アドレスが未入力・形式不正なら手入力分だけになる。

### 自分で足すコインのチェーン（`CHAINS`）

Other Coins の「コインを追加する」で**チェーンを選ぶ**。NEAR などは id と名前が決まっているので、アドレスだけ聞く。足したコインはそのコイン自身がアドレスを持ち（`o.addr`、カンマ区切りで複数可）、Wallets のいちばん下に欄が増える（`#xaddr`）。

| chain | 名前 | CoinGecko id | 取得元 |
|---|---|---|---|
| `near` | NEAR | `near` | NEAR RPC の `view_account` ＋ ステーク中の分（FastNEAR で預け先プールを一覧 → 各プールの `get_account_total_balance`） |
| `xrp` | XRP Ledger | `ripple` | `xrplcluster.com` の `account_info`（drops＝1e6。未有効化のアカウントは0） |
| `ton` | TON | `the-open-network` | `toncenter.com/api/v2/getAddressBalance`（nanoton＝1e9） |
| `atom` | Cosmos Hub | `cosmos` | `cosmos-rest.publicnode.com` の bank 残高 ＋ delegations（uatom＝1e6） |
| `apt` | Aptos | `aptos` | `fullnode.mainnet.aptoslabs.com/v1/accounts/{a}/balance/0x1::aptos_coin::AptosCoin`（1e8。404は0） |
| `doge` | Dogecoin | `dogecoin` | `api.blockcypher.com/v1/doge/main/addrs/{a}/balance` の `final_balance`（1e8） |
| `bnb` | BNB Chain | `binancecoin` | `bsc-rpc.publicnode.com` の `eth_getBalance` |
| `pol` | Polygon | `polygon-ecosystem-token` | `polygon-bor-rpc.publicnode.com` の `eth_getBalance` |

- チェーンを足すときは `CHAINS` に `{name, id, sym, ph, re, hint, bal}` を1つ足すだけ。`bal(a)` は枚数を返し、取れなければ throw する（前回の値が残る）。`VALID` にも自動で入る
- **`CHAINS` は `migrate()` の呼び出しより上に置くこと。** 下に置くと、自分で足したコインがある状態で開いたときに `Cannot access 'CHAINS' before initialization` で起動が止まる（実際にそうなった）
- 「ERC-20 トークン」は今までどおり `ethAddr` を使う。「手入力だけ」は自動で取らない
- **「手入力だけ」で id を `near` などにして足したコインも、そのチェーンのコインとして扱う**（`migrate()` と「コインを追加する」の両方。`CHAINS[k].id` と同じ id なら `chain` を入れる）。チェーンが無いままだと Wallets にアドレスの欄が出ず、ステーク中の分が数えられない（2026-12-14、NEAR のステーク分が出ないと言われた原因の候補）
- チェーンのコインでアドレスが無い・形が違うときは、Assets の内訳と Stake に「アドレスが入っていないので取れていません」と Wallets へのボタンを出す。黙って手入力の分だけにしない
- Diagnostics の `coins` 行に、自分で足したコインの id・チェーン・アドレスの有無（`addr=ok/bad/none`）・ステーク分が取れたか（`stk=yes`）を出す。アドレスと枚数そのものは出さない
- 見送ったもの：Sui（公開 JSON-RPC が廃止され gRPC だけ）、Polkadot（Subscan がキー必須）、Cardano（Koios が CORS を通さない）

SOL・TRX・LTC のアドレス欄は**カンマ区切りで複数入れられる**（`oAddrs()` が分割する）。ソラナのステーク用アカウントは自動で探すので足さなくてよい（足しても二重には数えない）。`ethAddr` は1つだけ（ETH・stLINK の取得が単一アドレス前提のため）。

### 目標比率（`S.tgt`）— コインごと・決めなくてもよい

`S.tgt = {キー: %}`。キーは `btc` / `eth` / `link` / `o:<CoinGecko id>`。**どのコインにも目標を決められ、決めなくてもよい**（ユーザーの希望：投資方針が変わっても使えるように）。新しく使う人は目標なしで始まる。

- 合計は100でなくてよい。100を超えたら注意だけ出す
- 使い道は Assets の行の「目標 ○%・±pt」と目盛り・輪の外側と、Trend の点線（コインごと）
- 以前の `S.target`（BTC 30 / ETH 20 / LINK 40 / その他 10 の4分類）は、`migrate()` が BTC・ETH・LINK の分だけ `S.tgt` に移す（その他は積立の対象外だったので移さない）。移したら `S.tgtV = 1` を立て、`S.target` と `S.otherTarget` は消す。古いバックアップを読み込んだときも移し直す（`applyBackup()` が `tgtV` を外してから読む）
- 目標を決めていないとき：Assets は案内とボタン、輪の外側の細い輪と凡例は出さない。Trend の目標線も出さない
- **vs Target（ずっと目標比率だったら、の試算）は 2026-12-13 にユーザーの希望で外した**（`vsTarget()` / `renderVs()` / `catT()` も削除）。**勝手に戻さないこと**

### 積立の振り分け（Monthly Plan）は外した

2026-12-13 にユーザーの希望で、Plan タブの Monthly Plan（積立額の振り分け・`allot()` / `plan()` / `etaMonths()`）と Cost & P/L を外した。いくら買ったか・元本は別で管理しているため。タブは **Buys** になり、中身は Add Buy と Buy Log だけ。`S.monthly` は残っているが使っていない。**勝手に戻さないこと**

---

## データの持ち方

localStorage のキーは2つだけ。構造を変えるときは `migrate()` に移行処理を足す。キー名のバージョンは上げない（`migrate()` で吸収する）。

### `triad.v1` → `S`（ユーザー入力・設定）

```
ethAddr   イーサリアム（ETH・LINK・stLINK・AAVE・UNI・AVAX）
btcAddr   ビットコイン（カンマ/空白区切りで複数可）
solAddr   ソラナ
trxAddr   トロン
ltcAddr   ライトコイン
stakedEth     ステーク中ETH（手入力）。**Trust Nodes（Kiln）の持分から自動で取れているとき（C.bal.staked.ETH > 0）は使わない**。使う量は ethStaked() で取る
stakedSol     ステーク中SOL（手入力）。**自動でステーク分が取れているとき（C.bal.staked.SOL > 0）は使わない**（二重に数えないため）。
              取れないときだけ、その他コインのSOL枚数に加算される。使う量は solStaked() で取る
manual        {btc, eth, link} 自動で取れない分の手入力
tgt           {キー: %} コインごとの目標。無くてよい。tgtV は旧 target から移し終えた印
others        その他コイン（手入力ぶんの枚数 q を持つ）。自分で足したものは custom:true と chain。
              CHAINS のチェーンなら addr（そのコインのアドレス。localStorage だけ）、erc20 なら contract と dec
monthly       毎月の積立額
aprOverride   {eth, link, sol, trx} 年率の手動上書き
theme         'auto' | 'light' | 'dark'（既定は auto＝端末の設定に従う）
haptic        更新時に振動させるか（既定 true）
history       日次の記録（下記）
view, hmode, hdays   表示状態（hdays は 30 / 90 / 0＝全部 / -1＝月末だけ）

hide          金額を伏せているか（目のボタン）
cur           'jpy' | 'usd' 表示通貨。USD換算は BTC の usd/jpy 比から出す
sort          'value'（金額順）| 'fixed'（決め打ちの順）
interval      自動更新の間隔（分）。0 でしない。許すのは 0/5/10/30/60 だけ。
              開いている間は30秒ごとに見て、この間隔がたっていれば取り直す。戻ってきたときは1分たっていれば取り直す（0 ならどちらもしない）
buys          買った記録（Buys タブの Add Buy）[{d, k, yen, q, gq, px, cur, fee, feeIn, send, fx, w}]。k は btc/eth/link/o:<id>
              yen = 払った額（約定金額＋取引手数料）を円にしたもの＝元本。q = ウォレットに届く枚数（gq − 枚数で引かれた取引手数料 − 送金手数料）
              gq 買った枚数 / px 1枚の約定価格（cur の通貨）/ cur 'usd'|'jpy' / fee 取引手数料 / feeIn 'cur'（通貨で払った）|'coin'（枚数で引かれた）
              send 送金手数料（枚数）/ fx 1ドルの円（USDのときだけ）
              以前の記録は {d, k, yen, q} だけ（q は押したときの価格での目安）。migrate() は約定の項目と w を捨てずに残す
              w は「まだウォレットに届いていない」に印を付けて記録したときの時刻（BTC・ETH・LINK だけ）。届いたら watchWallet() が外す
wq            ウォレットの枚数の見張りの基準 {btc|eth|link: {q, at, a}}。a はアドレスの指紋（fprint）で、アドレスそのものは持たない
wnew          ウォレットで増えたのを見つけて、記録を勧めている分 [{k, q, yen:その時の価格での見積もり, at}]
openCost      {btc,eth,link} の {yen, q}。以前の Cost Basis の値。**画面からは外したので使っていない**（データだけ残している）
gone          画面から消した組み込みコインの id
addrName      {アドレス: 名前}。アドレスごとの覚え書き
maskAddr      設定のアドレス欄を●で伏せるか
closed        日付が変わった時点の価格で締め終わった日 'YYYY-MM-DD'（まだなら空）
back          「過去6か月の記録を作り直す」の途中なら、始める日。終わったら空
bkAt          最後にバックアップした時刻
bkNag         30日バックアップしていないときに Assets で知らせるか（既定 true。お知らせの「もう出さない」で false、設定の Backup で戻せる）
bkSnooze      お知らせの「あとで」を押した時刻（そこから30日は出さない）
a2hsOff       「ホーム画面に追加」のお知らせを「閉じる」で消したか
lock          画面ロック {salt, hash, wa, waOk}。未設定なら null。waOk は、登録したパスキーをこの端末で一度でも呼び出せた時刻
pcoin, pdays  価格グラフで見ているコインと期間（pdays は 1 / 7 / 30 / 90 / 180 / 365 のどれか。既定 30）
pxTip         一度でも横スワイプしたら true。以後チャート下の案内を出さない
hbd           総資産のカードの裏に出す推移の期間（日）。7 / 30 / 90 / 365 / 0＝全部。既定 30
```

### `history` の1件（日次・自動）

```
d      'YYYY-MM-DD'
total  その日の総資産（円）
r      {btc, eth, link, other} 比率
q      {btc, eth, link} 枚数
sl     その日の stLINK 残高（自分の実績年率の計算に使う）
c      {'o:<id>': 比率} その他のコインごとの比率。Trend をコインごとに出すのに使う。これを足す前の記録には無い（Trend では「その他」にまとめて出す）
sq     {eth, sol, trx, near, atom} その日のステーク枚数（Rewards の累計に使う。near・atom は自分で足したチェーンの分）
px     {eth, link, sol, trx, near, …} その日の価格（円）。報酬を受け取った日の時価で円にするのに使う。これを足す前の記録には無い
at     記録した時刻。締めた日は午前0時（その日の終わり）
oq     {<CoinGecko id>: 枚数} その他のコインの枚数。締めの計算に使う。締めたら、いちばん新しい締めた日の分だけ残して消す
cl     1 なら、日付が変わった時点の価格で締めた記録
est    1 なら、あとから「作り直す」で埋めた目安の記録。sl と sq は入れない
fill   1 なら、更新が一度もなかった日を前の記録の枚数で埋めたもの。sl と sq は入れない（報酬と実績年率は前後の記録の間で数える）
```

`refresh()` が成功するたびに当日分を upsert する。手動の保存ボタンはない。

**その日の最後の値は、日付が変わった時点（端末の時計で午前0時）の価格で計算し直す（`closeDays()`）。** 以前は最後に更新したときの値がそのままその日の値になっていた（2026-12-26 ユーザーの希望で変更）。
- iPhone のアプリは閉じている間は動けず、サーバも無いので、0時に自分で起きて取ることはできない。次に開いたとき（開いたままなら0時を過ぎて30秒以内）に、0時ちょうどの過去の価格を取り寄せる
- 価格は1時間足の始値を Coinbase → Gate.io → Bitget（`usdAt()`）、無ければ CoinGecko（`cgAt()`）。ドル建ては**その時点の**為替（CoinGecko の USDT の円価格）で円にする。取れなければ2回目から今の為替
- 枚数は過去の分を取れないので、その日の最後の記録のもの。更新がなかった日は前の記録の枚数で埋める（30日前まで）
- `S.closed` は締め終わった日。それより前には触らない（**ユーザーが消した日を復活させないため**）。`oq` の無い昔の記録も計算し直さない
- 取れなければ2分あけてやり直す（`C.close`）。3回目からは、取れないコインだけ最後に更新したときの値段で締める。1つも取れなければ締めない
- **過去6か月の記録を作り直す**（設定 → Backup の `#rbBtn`。2026-12-26、アイコンを入れ直したユーザーの記録が消えたので足した）：押すと枚数を取り直し、`S.back`（始める日）を立てて `closeDays()` に任せる。**記録のない日だけ**を「いまの枚数 × その日の24:00の価格」で埋め、`est:1` を付ける（目安。途中の売買は分からない）。もう一度押すと `est` の日だけ計算し直す。始まりは `backFrom()`（6か月前の同じ日）
  - **枚数は、どの日も「いまの枚数」をそのまま使う**（2026-12-26 ユーザーの希望）。ブロックチェーンから過去の残高を取る案は、**当時取引所に置いていた分が抜けてしまう**ので採らなかった。勝手に変えないこと
  - 長い期間は Gate.io を先にする（1回1000本）。Bitget は20日より前だと `history-candles`（1回200本まで）。取得先ごとに抜けた時刻だけを次の取得先で埋める。コインは3つずつ取る（同時に頼むと断られる）
  - CoinGecko は90日より長く頼むと1日1点になるので、直近90日は別に取って重ね、点の間はならす。過去の為替が取れないときは、今の為替で代える前に4回目まで待つ
  - 取れなかった項目があるときは作らない（金額が足りなくなるため）
- 前日比は「前の日の24:00から」になる。Trend の一覧で日を開くと、いつの値かを出す（`hAt()`）

上限 `HKEEP`（800日）で古いものから捨てる。**確定申告（2〜3月）で前の年の1月分まで要るので、2年分より短くしないこと**（以前の400日だと、申告の時期に前年1月の報酬が消えていた）。

### `triad.cache.v1` → `C`（取得結果のキャッシュ）

```
prices   CoinGecko の価格
bal      {eth, link, stlink, btc, other:{SOL,TRX,AAVE,LTC,UNI,AVAX,…}, staked:{TRX, SOL, ETH}}
kiln     ETHステークの持分トークン探しの記録 {is:{トークン: Native20か}, tok:[見つけたトークン], for:アドレス, at}
dpx      日ごとの価格（円）1年分 {'<id>': {at, m:{'YYYY-MM-DD': 円}, src:'cg'|'cb'}}。報酬の円換算用。12時間キャッシュ
solScan  ソラナのステーク用アカウント探しの記録 {ウォレット: {acc:[見つけたアカウント], top, bot:読んだ範囲の新旧の署名, done}}
apr      {eth, link, sol, trx, src}
chart    価格グラフ {'<id>/<days>': {at, p:[{t, v}, …], src:'cg'|'cb'}}。寿命は chartTtl()、Coinbase から取ったものは10分
log      診断用の記録 [{t, w:どこで, m:内容, n:続けて起きた回数}] 最新30件。**アドレス・枚数らしき文字列は redact() で伏せてから入れる**
pxFrom   予備から取った価格の出どころ {id: 'cb'|'pp'|'gt'|'bg'}。CoinGecko から全部取れていれば空
close    日付の締めをやり直している間の控え {to:締める日, n:回数, at}
ppid     CoinPaprika の id を記号から探して覚えたもの {CoinGecko id: CoinPaprika id}
t        各取得の最終時刻。t.last は「試した」時刻、t.prices は「価格が取れた」時刻。
         t.pxSrc は価格の出どころ（'cg' CoinGecko / 'cb' Coinbase だけ / 'alt' CoinPaprika・Gate.io・Bitget も使った）。画面の「◯分前に更新」は t.prices で出す
```

`load()` は浅いマージなので、**`DEF` に実データを書くと新規の訪問者にだけ見える＝公開漏れになる**。

---

## 外部API（すべてキー不要・ブラウザから直接叩けることを確認済み）

| 用途 | エンドポイント |
|---|---|
| 価格（全銘柄・JPY/USD＋24h変化率） | `api.coingecko.com/api/v3/simple/price`（`include_24hr_change=true` 付き。`jpy_24h_change` が返る。20秒ごとに変わる `_` を付ける） |
| 価格の予備1（CoinGecko が取れないとき） | `api.coinbase.com/v2/exchange-rates?currency=JPY`（`1 / rates[記号]` が円の価格。BTC・ETH・LINK・SOL・AAVE・LTC・UNI・AVAX と USD。**TRX・NAORIS は無い**。24h変化率も無いので、そこだけ CoinPaprika から足す） |
| 価格の予備2（Coinbase に無いコイン） | `api.coinpaprika.com/v1/tickers/{id}?quotes=JPY,USD`（円建て・24h変化率あり。id は `PP` の表、無いコインは `/v1/search` で記号から探して `C.ppid` に覚える。無料は月2万回） |
| 価格の予備3 | `api.gateio.ws/api/v4/spot/tickers?currency_pair={記号}_USDT`（`last`・`change_percentage`。ドル建て） |
| 価格の予備4 | `api.bitget.com/api/v2/spot/market/tickers?symbol={記号}USDT`（`lastPr`・`change24h` は比率なので×100。ドル建て） |
| チャート・日ごとの価格の予備2・3 | `api.gateio.ws/api/v4/spot/candlesticks`（1回1000本。終値は `[2]`）→ `api.bitget.com/api/v2/spot/market/candles`（1回300本まで。終値は `[4]`）。ドル建てを今の為替で円に直す |
| チャート・日ごとの価格の予備 | `api.exchange.coinbase.com/products/{記号}-USD/candles`（ドル建てだけ。今の為替で円に直す＝目安。1回300本まで。**TRX・NAORIS は無い**） |
| ETHステークの持分トークン探し | `eth.blockscout.com/api/v2/addresses/{addr}/tokens?type=ERC-20` と `/addresses/{トークン}`（中身が Native20 か） |
| ETH・LINK・stLINK・AAVE・UNI 残高 | Ethereum JSON-RPC（`ethereum-rpc.publicnode.com` → `eth.llamarpc.com` → `rpc.ankr.com/eth`） |
| AVAX 残高 | `api.avax.network/ext/bc/C/rpc`（`eth_getBalance`） |
| SOL 残高・ステーク分 | `solana-rpc.publicnode.com`（`getMultipleAccounts`・`getSignaturesForAddress`・`getTransaction`） |
| TRX 残高 | `api.trongrid.io/v1/accounts/{addr}`（`balance` + `frozenV2`、単位は sun＝1e6） |
| BTC 残高 | `mempool.space/api/address/{addr}` → 失敗時 `blockstream.info/api/address/{addr}` |
| LTC 残高 | `litecoinspace.org/api/address/{addr}`（mempool.space と同じ形） |
| 自分で足したチェーン（NEAR・XRP・TON・ATOM・APT・DOGE・BNB・POL） | 上の「自分で足すコインのチェーン」の表。toncenter はキー無しだと1秒に1回まで（断られたら1.5秒待って1回だけやり直す）、blockcypher は1時間に100回まで |
| ETH 年率 | `eth-api.lido.fi/v1/protocol/steth/apr/sma`（stETH の7日平均） |
| stLINK 年率 | `yields.llama.fi/pools` |
| SOL 年率 | `yields.llama.fi/pools`（Solanaのリキッドステーキングの中央値＝あくまで目安） |
| TRX 年率 | `api.trongrid.io/wallet/listwitnesses`（投票報酬から自前で計算） |

### 既知の落とし穴

- **Solana の公式公開RPC `api.mainnet-beta.solana.com` はブラウザから 403 を返す。** `solana-rpc.publicnode.com` を使うこと
- `rpc.ankr.com/avalanche` と `rpc.ankr.com/solana` はAPIキーが要る。`rpc.ankr.com/eth` だけはキー不要
- `apilist.tronscanapi.com` は CORS が通らない。TronGrid を使うこと
- **Solana のステーク分は `getBalance` に含まれない。** 別のステークアカウントにあるため。列挙には `getProgramAccounts` が要るが、キー不要のRPC（publicnode / mainnet-beta / onfinality / drpc）は全部これを塞いでいる。なので取引履歴から探している（下の `fetchSol()` の項目）
- **CoinGecko の無料APIは、同じ回線から続けて呼ぶと 429 を返す。しかもその応答には CORS の許可が付いていない**ので、ブラウザからは 429 と分からず `TypeError`（ただの通信エラー）に見える。`cg()` はオンラインなのに通信エラーなら 429 とみなして `cgHold` で1分休ませ、その間の価格は `fetchPricesCb()`（Coinbase）で取る。「更新しても価格が変わらないことが度々ある」の主な原因はこれだった
- **CoinGecko の `simple/price` は `Cache-Control: max-age=30` と `s-maxage=60`（CDN）を返す。** ブラウザのキャッシュは `getJSON()` の `cache:'no-store'` で切り、CDN の60秒は URL に20秒ごとに変わる `_` を付けてかわしている。毎回変わる値にすると回数制限に当たりやすいので20秒単位にとどめる
- **CoinGecko の id は推測しない。** NAORIS は `naoris-protocol` ではなく `naoris`。間違っていても `simple/price` はエラーを返さず、そのキーを黙って省くだけなので価格0になって気づきにくい。id を変えるときは `migrate()` の `ALIAS` に旧idを登録して、保存済みの枚数を失わないこと
- **DefiLlama のプロジェクト名は変わる。** 以前は `stake.link` だったが現在は `stake.link-liquid`。完全一致で絞ると静かに壊れるので、前方一致（`/^stake\.link/i`）で見ること
- **SOLとTRXのネイティブステーキング年率は、どこも公開APIを出していない。** SOLは DefiLlama にあるSolanaのリキッドステーキング（JITOSOL・MSOL・INF・BSOL）の中央値で代用する。TRXは TronGrid の `listwitnesses` から `((128 + 8) × 28800 × 365) ÷ 上位127SRの得票合計 × 100` で計算する（128＝投票報酬、8＝ブロック報酬、28800＝1日のブロック数）。実際は投票先の還元率ぶん下がるので、画面にもその旨を出している
- **SOLのステーク分は、ウォレットの取引履歴から探している（`fetchSol()` / `solScan()`）。** ステーキングするとSOLはウォレットとは別の「ステーク用アカウント」に移り、ウォレットの `getBalance` には入らない。持ち主から一発で探す `getProgramAccounts` は、キー不要のRPC（publicnode・公式・drpc・ankr・onfinality・helius）ではどこも断られる。なので：
  1. `getSignaturesForAddress` でウォレットの取引を新しい方・古い方へ40件ずつ取る（古い履歴は更新のたびに読み進め、`C.solScan` に読んだ範囲を覚える）
  2. `getTransaction` で中身を見て、ステークの命令に出てくるアカウント（`stakeAccount`・`newSplitAccount` など）を拾う
  3. `getMultipleAccounts`（jsonParsed）で、持ち主が Stake プログラムで、権限者がそのウォレットのものだけ数える。閉じたものは一覧から外す
- **publicnode の制限：`getTransaction` はバッチで1件まで（なので1件ずつ5本並べる）、`getMultipleAccounts` は1回10件まで。** 超えると 400/403 になる
- TRXは `frozenV2` で自動で取れるので手入力欄はない
- **ETHのステーク分（Trust Nodes）は Kiln の仕組み（`fetchKiln()`）。** ステークすると、人に送れない「持分」トークン（Kiln の Native20 という契約）がウォレットに入り、`balanceOfUnderlying(自分)`（`0x3af9e669`）が今の ETH 換算の枚数を返す。Trust Nodes 用の契約アドレスは公開情報で見つからなかったので、Blockscout でウォレットの持っているトークンを一覧し、記号に大文字の `ETH` か名前に単語の ETH / Ether を含むもの（**`/eth/i` だと Tether を拾う**）について、中身が Native20 かを Blockscout に聞いて見分ける。聞けなかったものは次の更新で聞き直す
  - 同じアドレスで一度見つけた持分トークンは、一覧から消えても残して数える（Blockscout の一覧が一時的に欠けても見失わないため。全部引き出していれば 0 が返る）。アドレスを変えたら、前のアドレスのステーク分は消す
  - Trust Nodes が本当に Native20 なのかは、実際のウォレットで確かめていない（Coinbase Wallet 用の Native20 で動作確認した）。見つからなければ今までどおり手入力欄を使う
- **TRX・NAORIS の価格がいつも取れていなかった**（2026-12-14 ユーザーの指摘）。CoinGecko が回数制限で休むと予備の Coinbase に切り替わるが、Coinbase に TRX・NAORIS が無かったため。ユーザーが選んだ **CoinPaprika → Gate.io → Bitget** を予備に足した（`ALT` / `altFill()` / `fetchPricesAlt()`）。どれもキー不要・ブラウザから直接取れることを確かめてある
  - 価格の順番：CoinGecko →（休み中・失敗なら）Coinbase → 足りないコインだけ CoinPaprika → Gate.io → Bitget。Coinbase から取ったコインの24h変化率は CoinPaprika から足す（ユーザーの希望。取れなければ —）。CoinGecko が答えても抜けているコインがあれば、そこだけ予備で埋める。どこから取ったかは `C.pxFrom`（Diagnostics の `alt=`）。上の更新時刻には「（予備の取得先から）」と出る
  - Gate.io・Bitget は記号（`exSym()`）で引くので、同じ記号の別のコインを拾うおそれがある。**前回の値と5倍以上違えば使わない**（`pxSane()`）
  - 見送ったもの：CryptoCompare・MEXC・KuCoin（ブラウザから CORS で断られる）、Binance・OKX・Bybit・HTX・Kraken・bitbank（NAORIS が無い）
- **チャートは CoinGecko → だめなら Coinbase のローソク足**（`cbCandles()`）**→ Gate.io → Bitget**（`exCandles()`）。休み中（`cgHold`）なら最初から予備。報酬の円換算に使う日ごとの価格（`fetchDailyPx()`）も同じ順ドル建てなので今の為替（`usdJpy()`）で円に直していて、過去の為替の動きは入らない。画面の注記にもそう出す

---

## 実装の地図

```
fetchPrices()  MAIN + S.others の価格。CoinGecko → だめなら Coinbase → 少し待って CoinGecko をもう1回
cg(url)        CoinGecko を呼ぶ。429（や CORS の付かない通信エラー）なら cgHold を1分立てる
fetchPricesAlt(ids) 予備の価格。Coinbase（CB の対応表）→ 足りないコインを altFill() で CoinPaprika → Gate.io → Bitget（ALT）
exSym(id) / ppId(id) / pxSane(id, jpy)  取引所での記号 / CoinPaprika の id / 前回と5倍以上違う値をはじく
exCandles(id, days)  Gate.io → Bitget のローソク足（チャートと日ごとの価格の予備）
rpc()          Ethereum RPC（複数エンドポイントを順に試す）
fetchEth()     ethAddr から ETH残高 + LINK残高（LINKT）+ stLINK残高
linkWal()      ウォレットの LINK ＋ stLINK
fetchBtc()     btcAddr（複数可）から BTC残高を合算
fetchOthers()  その他コインの残高。チェーンごとに分岐、1つでも失敗したら throw
CHAINS         自分で足すコインのチェーン（NEAR など）。bal(a) で枚数を取る。nearQ() / nearBal() は NEAR 用
xBad(o) / nameRows(list)  自分で足したチェーンのアドレスの形チェック / アドレスごとの名前の欄
ncSync()       「コインを追加する」で、選んだチェーンに要る欄だけ出す
fetchApr()     ETH・stLINK・SOL・TRX の年率。12時間キャッシュ
runJobs(keys, byUser)  指定したジョブだけ走らせる。失敗チップのタップで1つだけ取り直すのに使う。
                **同時に1つだけ**（busy）。走っている最中に頼まれたら、その終わりを待って合流する
refresh(byUser)  全部まとめて実行 → recordToday() → render()。自分で更新したときは、見ているチャートも取り直す（pxForce）

fromRaw(raw, dec)  16進/数値の生残高を小数に（decimals対応）
VALID / oAddr / isAuto   チェーンごとのアドレス検証と、自動取得するかの判定
snapshot()     今の枚数・金額・比率を計算
coinInfo(k, sn) コインのキーから {sym, col, q, v, px, …}。allKeys() / symOf() / colOf() / decOf()
tgtOf(k) / tgtKeys() / tgtSum()  目標（S.tgt）
recordToday()  その日の記録を upsert
closeDays()    終わった日を午前0時の価格で締める。closeTodo() が締める日の一覧。更新のあとと30秒ごとに呼ぶ（済んでいれば何もしない）
dayChange()    前日比
ownApr()       自分のstLINK残高の増え方から年率を出す（下記）
detail(k, sn)  配分タブの行を開いたときの内訳（メイン3銘柄は取得元ごと、その他は銘柄ごと）
upx(v)         1枚あたりの値段の書式。桁に合わせて小数点を変える（100以上0、1以上2、0.01以上4、それ以下8）
renderUpx(sn)  Assets タブの Unit Prices。1枚あたりの値段と 24h 変化率を、横にめくる札（`.tick`）で出す。出した一覧を pxList に残す。描き直してもめくった位置（scrollLeft）は保つ
renderPrice()  チャート画面（v-px）。Unit Prices の行をタップすると開く
pxPos(sn)      いま見ているコインを自分がどれだけ持っているか。持っていなければ null
renderPxMine() チャート画面の My Position（保有・評価額だけ）
chartTtl(days) 価格グラフのキャッシュの寿命。「日」5分・「週」15分・それより長い期間は1時間
kick(els, cls) 入りの動き（in / in-r / in-l）を付け直す
priceCoins()   チャート画面で横にめくれるコインの並び。pxList があればそれを使うので Unit Prices と必ず一致する
stepCoin(d)    隣のコインへ。端までいったら反対側に回る。横スワイプと矢印キーから呼ぶ
#pxFig のブロック  チャートの横スワイプと、長押しの十字線（touchstart / touchmove / touchend）
render()       価格を計算し直して上の総額を描き、全画面に「描き直しが要る」印を付けて、今見ている画面だけ描く（paint）
PAINT / paint() 画面ごとの描画関数の表と、印の付いた今の画面だけを描く関数。show() も paint() を呼ぶ
prepaint()     見ていない画面を、手が空いているときに1つずつ先に描いておく（チャート画面は除く）
handBusy() / handFree() 指が触れている・スクロール中か / 終わるまで待つ
saveSoon()     少しあとにまとめて保存（画面の切り替えなど）。閉じる・裏に回るときは必ず書き出す
scrollMem      タブごとのスクロール位置
render*()      各画面の描画（renderTop / renderHome / renderPlan / renderStake / renderHist / renderSet）
setTotal(v)    総資産の数字を前の値から転がす（0.7秒）
renderStake()  Stake の1銘柄1行と Rewards。行の開閉は openStk、グラフは開いた行だけ drawStk() で描く
periods(sn)    1W / 1M / YTD / 最高値からの下落。窓の6割に満たない古さの記録しかなければその期間は出さない
bf / bCalc() / bPreview() / renderBuyForm() / bOpen(o) / bSave() / bReset()  Buys の Add Buy（買った記録の入力と直し）
renderPlan() / renderBuyLog()  Buys タブ（Add Buy と Buy Log だけ）
shareC(sn) / hShare(h) / trendKeys(H) / tSym / tCol  Trend をコインごとに出す。記録の c を読み、無い古い記録は「その他」にまとめる
stkChains()    自分で足したコインのうちステークを数えるもの（CHAINS の stake:true＝NEAR・ATOM）。Stake の行と Rewards に足す
watchWallet(keys) 取得のあと、ウォレットの BTC・ETH（ステーク込み）・LINK（stLINK込み）が増えていたら S.wnew に入れる
wnewHtml()     S.wnew を Assets のお知らせにする（記録する → Add Buy を開く／買った分ではない）
yearly()       年ごとの {start, end, inv, diff, gain, days}
rewardsOf(get) ステークで増えた枚数の累計。1日あたり0.3%以内の増加だけ足す
stackChart(svg, H, K)  コインごとに積み上げた面グラフ
fetchChart(id, days)  CoinGecko の market_chart → だめなら Coinbase（cbCandles）。約90点に間引いてキャッシュ
fetchKiln(a)   ETHステーク分（Kiln の持分トークン）を探して合計する
ethStaked() / solStaked()  ステーク中の枚数。自動で取れていればそれ、無ければ手入力
fetchDailyPx(id) / needDpx(ids)  日ごとの価格1年分（報酬の円換算用）。足りないときだけ裏で取りにいく
pxOn(it, d)    その日の価格。記録の px → 日ごとの価格（前後3日まで）
renderRewards() Rewards。枚数・円換算・年ごとの合計・申告用CSV（rwRows）
saveFile(name, text, type)  指で操作する端末は共有シート（「"ファイル"に保存」→ iCloud Drive）、ほかはダウンロード
addrBad(k, v)  アドレスの形チェック（チェックサムまでは見ない）
dl() / applyBackup() / markBackup()  バックアップのファイル保存・読み込み
applyLock(on) / pinHash() / tryPin() / tryBio()  画面ロック
migrate()      古い保存データの移行。起動時とバックアップ読み込み後に呼ぶ
applyTheme()   S.theme から data-theme と theme-color を決める
applyHaptic()  S.haptic から html.nohap を付け外しする
buzz(n) / tick()  振動（下記）
#ptr のブロック  引っ張って更新（touchstart / touchmove / touchend）
```

画面は5タブ：Assets `home` / Plan `plan` / Stake `stake` / Trend `hist` / Settings `set`

- Assets：Allocation（**コインごとの割合が主役**。輪と1コイン1枚のタイル）/ Unit Prices（**横にめくるコインの札**。全部のコインが並ぶので畳まない）（1枚あたりの値段。行をタップするとチャート画面へ。**この並びがそのままチャート画面の横スワイプの順番になる**）
- Buys（id は今までどおり `plan`）：Add Buy（買った記録の入力）/ Buy Log（タップで Add Buy で直す）
  - **Add Buy は取引所の約定をそのまま打ってもらう**（ユーザーの希望。見積もりより正確なため）：約定日・コイン（全コイン）・払った通貨（USD / JPY）・買った枚数・1枚の約定価格・取引手数料（通貨か枚数か選ぶ）・送金手数料（枚数）・その日の1ドル（USDのとき。既定は今のレート）・「まだウォレットに届いていない」
  - 下に「払った額（元本）・ウォレットに届く枚数・取得単価（手数料込み）」をその場で出す。今日より先の日付・届く枚数が0以下は断る
  - お知らせの「記録する」は、コインと枚数・日付を入れて Add Buy を開く。お知らせから開いたときは保存した時点でお知らせを消し、「届いていない」は出さない
- Stake：Staking（1年で増える見込みの合計と、1銘柄1行。行にはステーク中の枚数とその金額（円）を出す。タップで何年後の枚数・グラフ・年率の出どころ・年率の上書きが開く）/ Rewards（ステークで増えた枚数と、増えた日の時価での円換算。年ごとの合計と申告用CSV）
- Trend：Trend（推移・Share / Value / Stack、30D / 90D / All / 月末。**Share と Stack はコインごと**。点線はコインごとの目標）/ Yearly
  - **下の一覧は新しい3日分だけ出して、残りは「すべて見る（N日分）」で開く**（`hAll`。開いても直近60日まで）。ずっと伸びていくのが嫌というユーザーの希望
  - **一覧の行はコインごとの % を出さない。行（金額を含めてどこでも）をタップしたときだけ**、積み上げの帯と % が開く（`openH`。開閉は `.dwrap` と `inert` の付け替え）。「削除」はそのまま
  - **記録を手で足す・直すフォームと、一覧の金額をタップして直す機能は 2026-12-13 に外した**（ユーザーの希望：修正はしない。記録は更新のたびに自動で付く）。**勝手に戻さないこと**
- Settings：4つのカテゴリ（`<details class="grp">`）に畳んである。**既定は全部閉じている**
  - `#g-hold` **Holdings** — Wallets / Manual Entry / Other Coins
  - `#g-plan` **Strategy** — Target Mix
  - `#g-look` **Appearance** — Display / Haptics
  - `#g-data` **Data** — Backup / Lock

  中のカードは `<section class="sub">` で、見出しは `<h3>`。**閉じていても DOM には居る**ので `renderSet()` はそのまま動く。開閉は保存しない（起動時はいつも畳まれている／使っている間は開いたまま）。
  Assets の案内から飛ぶボタンは `data-go="set" data-open="g-hold"` のように書くと、そのカテゴリを開いてスクロールする。

これに加えて、タブを持たない画面が1つある：**チャート画面 `px`（`#v-px`）**。Unit Prices の行をタップすると `show('px')` で切り替わる。下のタブは来た道の Assets を点けておき（`show()` の `tv`）、**`migrate()` で `S.view` に `px` を残さない**ので、開き直すと Assets に戻る

チャート画面の中身は**トレーディングビュー式**。ボタンを並べず、横の動きで切り替える

- **コインはチャートを横スワイプ**して変える（`stepCoin()`）。いま何枚目かは見出しの右の点（`#pxDots`）だけで示す。端までいくと反対側に回る。PCと支援技術のために左右矢印キーでも変えられる
- **期間は 日 / 週 / 月 / 3ヶ月 / 6ヶ月 / 年**（`data-pd` = 1 / 7 / 30 / 90 / 180 / 365）。`.pxseg` は幅が足りなければ横にスライドする帯。選んでいるものは `renderPrice()` が `scrollLeft` を直に入れて中央に寄せる（`scrollIntoView` は縦にも動いてしまうので使わない）
- **チャートを見ている間は総資産額を出さない**。`show()` が `<html>` に `pxv` を付け、`html.pxv .hero{display:none}` で消す
- 横スワイプの当たり判定は `#pxFig` に直接付けてある。**縦に動いている間は何もしない**（最初の10pxで軸を決めて `lock` に持つ）ので、引っ張って更新とページのスクロールはそのまま使える。横と決まったときだけ `stopPropagation()` して `#ptr` に渡さない。**`.pxfig` の `touch-action:pan-y` を外さないこと**
- 横軸の目盛りは「日」だけ `HH:MM`、それ以上は `M/D`。どちらも**端末の時計**で考える（`toISOString()` だとUTCにずれるので使わない）
- **長押ししてなぞると十字線が出て**、その時点の値段と日時が上の大きな数字に入れ替わる。指を離すと現在値に戻る。長押しの判定は320ms、10px動いたら長押しではなくスワイプとみなす。マウスのある端末では重ねるだけで読める（`matchMedia('(hover:hover)')`）
  - 十字線は `lineChart()` が `svg._geo` に置いていく座標（`X` / `Y` / `n` / `ix` / 余白 / 幅高さ）を使って位置を出す。**`lineChart()` の余白やスケールを変えるときは `_geo` も合わせること**。描き直しのたびに入れ替わるので、`g.n !== hit.p.length` なら古いとみなして何もしない
- チャートの下に**その期間の高値・安値**（`#pxHl`）。市場の値段なので `S.hide` では伏せない
- その下に **My Position**（`#pxMine`）。保有枚数と評価額だけ。**そのコインを持っていないときは丸ごと出さない**。平均取得単価・損益・チャートの平均取得単価の破線は 2026-12-13 にユーザーの希望で外した（元本は別で管理しているため）。**勝手に戻さないこと**
- **右端には今の価格を足して描く**（`pxPts`）。キャッシュが1時間前のものでも、チャートの最後と上の大きな数字がずれない。十字線も `pxPts` を使う
- **価格グラフの横軸は時刻の比で置く**（`lineChart()` に `t` を渡す）。点の順番で等間隔に置いていたときは、古いキャッシュの最後から今の価格までの何時間分が1目盛りに詰まり、更新すると急に値が飛んだように見えていた。目盛りの文字は画面上の間隔で間引く。十字線は `_geo.ix(x)`（いちばん近い点の番号）で点を拾う。Trend と Stake のグラフは今までどおり等間隔
- スワイプで次々めくっているときは、止まってから（0.26秒）取りにいく（`pxTimer`）。途中のコインまで取ると回数制限に当たる。取りにいっている間は `.pxfig.load` で薄い下地を流す
- CoinGecko が休み中（`cgHold`）は Coinbase から取る。Coinbase に無いコイン（TRX・NAORIS）だけは待って、明けたら自動で取りにいく
- **キャッシュが古くなっていたら、出したまま裏で取り直す**（`chartTtl()`）。取れなかった組み合わせは `pxFail` に時刻を控えて60秒は再試行しない。**これを外すと、取得に失敗したときに取りにいき続ける**（`renderPrice()` → `fetchChart()` 失敗 → `renderPrice()` の輪になる）

ステークタブは4つ：ETH（`ethStaked()`・自動、取れなければ手入力）/ stLINK（`C.bal.stlink`・自動）/ SOL（`solStaked()`・自動、取れなければ手入力）/ TRX（`C.bal.staked.TRX`・自動）。
これに、自分で足した NEAR・ATOM（`stkChains()`）を持っていれば足す。枚数は `CHAINS` の `bal()` が `{sum, staked}` を返し、`C.bal.staked[記号]` に入る。年率は NEAR だけ DefiLlama の NEAR のリキッドステーキング（今は rNEAR だけ）で目安を出す。ATOM は公開の年率が無いので「—」（上書きできる）。ATOM の報酬は受け取るまで委任額に入らないので Rewards には出ない

**描くのは今見ている画面だけ**（`render()` → `paint()`）。ほかの画面は `dirty` に入れておき、手が空いたら `prepaint()` が裏で1つずつ描く（タブを押した瞬間に描かずに済むように）。
**見ていない画面は `display:none` ではなく `content-visibility:hidden` で隠している**（対応していない端末だけ `display:none`）。中身の配置を覚えたままにできるので、タブの切り替えで配置を計算し直さない（測ると 30ms → 4ms）。`prepaint()` は描いたあと中の要素の位置を1回読んで、配置を先に済ませておく。
グラフ（`lineChart()` / `stackChart()`）は、同じデータ・同じ大きさなら描き直さない（`svg._wh`）。タブを開くたびに大きさの監視（ResizeObserver）が呼ばれるため。
更新が終わったときの描き直しは、指が離れてスクロールが止まるまで待つ（`handFree()`）。
以前はタブを押すたび・更新のたびに全画面（グラフ込み）を描き直していて、これがもたつきの元だった。
**画面を足したら `PAINT` に登録すること。** 登録しないと一度も描かれない。Settings の画面ロックのカード（`renderLock()`）は `PAINT.set` で描いている

**Assets の Allocation はコインごとの割合が主役**（ユーザーの希望。以前は輪のまん中に「いちばん足りない」コインを出し、行も BTC・ETH・LINK・その他の4分類だった。戻さないこと）
- `coinList(sn)`：持っているか目標を決めたコインだけ1枚ずつ（BTC・ETH・LINK も、何も取れていないうちだけは全部出す）。並びは `S.sort`（金額順／BTC・ETH・LINK のあとに金額順）
- 輪（`renderRing()`）：内側の太い輪がコインごとの今の割合、外側の細い輪がコインごとの目標（目標が無ければ外側の輪と凡例は出さない）。まん中は選んでいるコインの割合を大きく。**自分でタップするまで（`ringPick`）はいちばん大きいコイン**。輪をタップでそのコイン。**まん中のタップで次のコインへ回す機能は 2026-12-13 に外した**（ユーザーの希望。戻さないこと）
- 行の右は総資産に占める割合。目標を決めたコインだけ「目標 ○%・±pt」とバーの目盛りを付ける
- `#tgap` は、目標が無ければ「決めなくても使えます」とボタン、あれば合計が100%と違うときだけひと言。コインごとの差は行に出ているので一覧にはしない（Assets が長くなるため）
- Allocation と Unit Prices の説明文は外した（画面が長くなるため）。「ホーム画面に追加」のお知らせは「閉じる」で消せる（`S.a2hsOff`）
- その他のコインの色は `ocol()`：SOL・TRX は決まった色、ほかは `S.others` の並び順で `--x1`〜`--x6` を回す（Unit Prices も同じ色）

Assets の行はタップで内訳が開く（開閉状態は `openRow`。保存しない）。
**自動で取った枚数にステーク中の分が混ざっているコインは、内訳で「ウォレット」と「ステーキング中」に分ける**（`stakedOf(o)`）。対象は TRX・SOL と、自分で足したステークできるチェーン（`CHAINS` の `stake:true`＝NEAR・ATOM）。**ステークできるチェーンを足したら、ここも自動で効く。コインの記号で決め打ちしないこと**（以前は TRX と SOL だけを決め打ちしていて、NEAR のステーク分が出ていなかった。2026-12-14 ユーザーの指摘）
内訳の金額（`.det .v`）は縮ませない（`flex-shrink:0`）。縮むと右端が切れていたキーは BTC・ETH・LINK が `btc` / `eth` / `link`、その他のコインが `o:<id>`。
金額が長いと右の「目標 ○%」と重なるので、`.row .q` は折り返す指定にしてある（`white-space:normal`）。省略記号にすると金額が読めなくなるので戻さないこと。

### stLINK の年率（`ownApr()`）

1. `history` の `sl`（stLINK残高）を新しい方から遡る
2. 1日あたりの増加が 0〜+0.3% の範囲なら「利息で自然に増えた」とみなして続ける
3. 減った、または +0.3%/日を超えて増えた日は入出金とみなし、そこで打ち切る
4. その区間が **7日以上** あれば、複利の年率に換算して採用する
5. 7日に満たなければ DefiLlama の値を使う

手動上書き（`aprOverride`）があれば、それが最優先。

---

## あとから足した機能と、その落とし穴

### 表示まわり

- **金額を伏せる（`S.hide`）** — 目のボタン。`mny()` が `¥•••••` を返すようになる。**金額を出す所は必ず `mny()` を通すこと。** `yen()` を直に呼ぶと伏せても見えてしまう
- **1枚あたりの値段（Unit Prices / `upx()`）** — 市場の値段で持ち高は分からないので、**`S.hide` で伏せない**（`mny()` を通さず `upx()` を使うのはこの行だけ）。`S.cur` には従う。24h変化率は `simple/price` の `include_24hr_change=true` から。**古いキャッシュにはその値が無い**ので、無ければ — と出して案内を添える
- **USD表示（`S.cur`）** — カードの下端のドル換算（`#totalUsd`）をタップで切り替わる（総額のタップはカードを裏返すのに使うようになった）。レートは BTC の `usd / jpy` から出しているので、**価格が未取得だと換算できない**（`rate()` が 0 を返すので円のまま出す）
- **上部の更新時刻（`updLabel()`）** — 価格が取れなかったときは「価格は 12/11 21:50 時点・いまは取れませんでした」と、出している価格の時刻を言う（「たった今更新・取れませんでした」と食い違わないように）
- **相対時刻（`ago()` / `agoW()`）** — 「たった今に更新」にならないよう、助詞は `agoW(t, '更新')` で付け分ける。`ago()` の戻り値に直接 `'に更新'` を足さないこと
- **総額の大きさ（`fitTotal()`）** — 桁が多くて `.hero` の幅に入らないときだけ、総額の文字を小さくする（幅320pxで12桁を超えると横にはみ出していた）。転がしている間は長いほうの値で大きさを決め、画面の幅が変わったら測り直す
- **その他コインの id 違い** — 枚数があるのに値段が取れないとき（CoinGecko から取れた回だけ）、Assets の Other の内訳に「id が CoinGecko と同じか確かめて」と出す。黙って ¥0 にしない
- **失敗チップのタップで再取得** — **取れなかったものだけ**チップを出す（全部取れていれば何も出さない）。`JOBS` に日本語キーで登録してある。`runJobs(['価格'])` のようにキー名で呼ぶので、キーを変えたらチップ側も変わる

### 買った記録

- **枚数はウォレットが正**（ユーザーの使い方：取引所でドル建てで買い、ウォレットに移す。送金手数料で少し減る）
  - 買った記録（Add Buy）は**約定の控え**。枚数はどこにも足さない（届く枚数 q は、届いたかどうかの突き合わせに使う）
  - **元本・平均取得単価・損益はアプリでは出さない**（2026-12-13 に Cost & P/L・Cost Basis・チャートの平均取得単価をすべて外した。ユーザーが別で管理している）
  - 以前は「取引所で買ったので、手入力の枚数にも足す」（既定でオン）があり、ウォレットに移すと二重に数えていたので外した。**戻さないこと**
- **ウォレットに増えた分の記録を勧める（`watchWallet()`）** — 記録の付け忘れを防ぐため
  - 取得のたびに、ウォレットの枚数（手入力は含めない）を基準 `S.wq` と比べる。**初めて・アドレスを変えたときは基準を置くだけで聞かない**（もともと持っていた分を「買った」と聞かないため）。減ったら基準を下げるだけ
  - 増えた分のうち、**1,000円に満たないもの・1日0.3%（最大7日分）以内のものはステーキング報酬とみなして聞かない**
  - Add Buy で「まだウォレットに届いていない」として記録した分（`w`）と古い順に突き合わせ、残りが記録済みの3割を超え、1,000円以上のときだけ聞く（送金手数料や値動きのずれは見逃す）。一部だけ移したときは残りの `w` を次のために取っておく。30日届かない `w` は外す
  - お知らせは Assets のいちばん上。「記録する」で Buys の Add Buy を、届いた枚数と日付を入れて開く（約定の価格・手数料はユーザーが取引所を見て入れる）
  - LINK は `linkWal()`（LINK ＋ stLINK）で見る。LINK を stLINK にしても合計は変わらないので聞かない
- **`rewardsOf()`** — `ownApr()` と同じ 0〜+0.3%/日 の考え方。増えた日ごとの枚数（`ev`）も返す。手入力のステーク枚数は、ユーザーが更新したときしか増えない
- **報酬の円換算** — 日本の税金では、ステーキング報酬は受け取った時点の時価で雑所得になる。なので「増えた日の価格 × 増えた枚数」を足す。価格は記録の `px` → 無ければ `C.dpx`（CoinGecko、だめなら Coinbase）。**過去の価格は1年分しか取れない**ので、`px` を残し始める前で1年より古い日は円にできない（画面にそう出す）。1日1回の記録からの目安なので、申告の前に照らし合わせるよう画面に書いてある。**消さないこと**
- **Yearly の記録のない年** — 買った記録だけあって資産の記録が無い年は、増減が分からないので `yearly()` が `diff` / `gain` を null にする。画面は「—」、CSV は空欄。0 と置くと積立の分だけ損したように見えていた

### 入力

- **数字の入力（`num()`）** — 全角の数字・小数点・マイナス（「０．５」「−」）も半角にそろえて読む。枚数・ステーク枚数・その他の枚数は `Math.max(0, …)` でマイナスにしない。目標は 0〜100（小数1桁。0か空で目標なし）、年率の上書きは 0〜100%（数字が無ければ上書きなし）、積立額は 0 以上
- **目標が無い・全部0** — `allot()` は割り算せず、何も振り分けない（NaN にしない）
- **消すボタンの二度押し** — 履歴・買った記録の「消す」「取り消す」は、1回目で確かめの表示に変わり、**0.4秒より後の**2回目で消す（ダブルタップで1回目と2回目が同時に届いて、確かめずに消えていた）
- **貼り付けボタン** — `navigator.clipboard.readText()`。**権限が無いと例外が出る**ので、必ず catch して「長押しで貼り付けてください」と出す
- **アドレスの形チェック（`addrBad`）** — 正規表現だけ。チェックサムは見ないので「たぶん違う」までしか言わない。文面も断定を避けてある
- **アドレスを変えたとき** — 変えた時点で `renderSet()` を呼んで形の注意をすぐ出す（取り終わるまで出なかった）。更新の途中でアドレスが変わったら、`runJobs()` が終わったあとに `addrSig()` を見比べて、全部取り直す（前のアドレスの結果で上書きされていた）
- **アドレスを伏せる（`S.maskAddr`）** — `-webkit-text-security:disc`。`type="password"` にすると iOS がパスワード管理を出してくるので使わない
- **コインの追加・削除** — 追加は `custom:true` を付ける。組み込みコインを消すと `S.gone` に入り、`migrate()` が次回以降も復活させない。**`migrate()` は `OTHER_DEF` を正としつつ、`custom` なものと保存済みの枚数を引き継ぐ。ここを壊すとユーザーが入れた枚数が消える**
- **行の中で手入力を直す** — `data-mk` の付いた `<input>`。内訳の中なので、`[data-row]` のクリックハンドラの先頭で `.det input` を除外している（入れないと入力欄をタップした瞬間に行が閉じる）

### 守り

- **オフライン（`sw.js`）** — ネット優先・失敗したらキャッシュ。「開き直せば最新になる」性質を保つため、キャッシュ優先にはしない。**外部API とフォントは素通し**（オリジンが違うものには触らない）。ページは `?xxx` を外して1つだけ入れる
- **新しい版の自動読み込み（`checkUpdate()`）** — ホーム画面のアプリは裏に回しても終わらずに止まっているだけなので、直した版がなかなか読み込まれなかった（2026-12-14、NEAR のステーク表示を直したのに出ないと言われた原因）
  - 戻ってきたとき・つながったとき・開いたまま30分ごとに `index.html?buildcheck` を `cache:'no-store'` で取り、`BUILD` が違えば `?b=<新しい版>` を付けて読み込み直す
  - **URL は毎回同じ `?buildcheck` にすること。** `sw.js` はクエリ付きのURLごとにキャッシュへ入れるので、時刻などを付けるとキャッシュが増え続ける
  - 文字を打つ欄にカーソルがあるとき・Buys と Settings を開いているときは、打ちかけの内容を消さないよう自動ではせず、下に「新しい版があります・タップで読み込み直す」（`#updBar`）を出す
  - 同じ版のために何度も読み込み直さない（`sessionStorage` の `triad.upd.for`）
  - ロックが開いている状態でアプリが自分で読み込み直したときだけ、30秒以内ならロックをもう一度は聞かない（`triad.upd.unlocked`）。普通に開いたときは今までどおり聞く
  - **`BUILD` は直すたびに必ず変えること。** 変えないと自動で読み込み直さない
- **保存の失敗（`saveFail`）** — `save()` が localStorage に書けなかったら（空き容量不足など）、Assets のいちばん上に「保存できませんでした。バックアップを取って」と出す。次に書けたら消す
- **`navigator.storage.persist()`** — 起動時に1回だけ頼む。iOSの7日ルールはホーム画面アプリなら対象外だが、容量が逼迫したときの削除は別なので、これが効いていると安心
- **空っぽのとき** — 記録もアドレスも枚数も無ければ、Assets に「ファイルから戻す」を出す（`data-restore`）。読み込みのファイル選びは種類で絞らない（`.txt` などで保存されると選べなかったため）
- **ホーム画面のアプリを消すと、iPhone では中のデータも消える。** ユーザーに消して入れ直すよう頼むのは、バックアップのファイルがあることを確かめてもらってからにする（2026-12-26 に実際に消えた）
- **バックアップ** — ファイル保存・読み込み・CSV書き出し。iPhoneでは `saveFile()` が共有シートを出す（`a.download` だとホーム画面アプリでは中身が開くだけで保存しにくいため）。共有シートを閉じたら（`AbortError`）バックアップしたことにしない。CSV は Excel 向けに `﻿`（BOM）を先頭に付ける。30日バックアップしていないと Assets に催促が出る（「あとで」で30日黙る・「もう出さない」で消える。設定の Backup のチェックで戻せる）
- **画面ロック（`S.lock`）** — 暗証番号は `SHA-256(salt + ':' + pin)` だけ保存する。Face ID / Touch ID は WebAuthn のプラットフォーム認証器で、**署名の検証はしていない**（サーバがないため）。あくまで端末の持ち主確認で、暗号の鍵ではない。**暗証番号は常に使えるままにしておくこと**（生体が使えない端末で開けなくなる）
  - `.lockv` は `display:grid` なので、`[hidden]` を効かせるために `.lockv[hidden]{display:none}` が要る。消すとロック解除後も画面が残る
  - 5分以上アプリを離れて戻ると、もう一度聞く。ロック中は取り直しを見送るので、開けた時点で古ければ（1分超）すぐ取り直す
  - バックアップを読み込んだら `waOk` を 0 に戻す（顔や指紋の登録は端末ごとなので、別の端末のバックアップで自動の Face ID が立ち上がると、無いパスキーを探しに行く）
  - **一度でも呼び出せた（`waOk`）端末だけ**、ロック画面が出たらすぐ Face ID を立ち上げる（`tryBio(true)`）。端末がボタンを押してからでないと断る場合は、黙ってボタンを残す（エラー文は出さない）
  - `waOk` を見ずに自動で立ち上げると、登録が端末に残っていないとき（iCloud キーチェーンが切れている・パスキーを消したなど）に iOS が「別の端末のパスキー」（QRコード）の画面を出してしまう。実際にそうなった
  - 呼び出しは `bioGet()`。`transports:['internal']` で「この端末の中」と伝える
  - 正しい番号まで打てたら「開く」を押さなくても開く（`input` で毎回照合。違っていても打っている途中は何も言わない）
  - 設定の Lock には「試す」（呼び出せるか確かめて `waOk` を立てる）と「登録し直す」がある。失敗したときはエラーの名前（`NotAllowedError` など）も出す

- **Diagnostics（設定 → Data）** — `runJobs()` で失敗したジョブと、画面のエラー（`error` / `unhandledrejection`）を `logErr()` が `C.log` に残す。「コピー」で端末・状態・記録を文字にしてくれるので、不調の相談にはこれを貼ってもらう。`BUILD` は直したら日付を上げる

### できないこと（調べた上で見送ったもの）

- **QRコードでアドレスを読む** — `BarcodeDetector` が iOS で使えない（17以降フラグのみ、18以降は壊れている）。WASMのライブラリが要るので単一ファイル構成と両立しない
- **価格アラートの通知** — iOSのWeb Pushはホーム画面アプリなら動くが、プッシュを送るサーバが要る。アドレスをサーバに預けることになるので見送り
- **取引所との自動連携** — APIキーが要るので、ルール6に反する

---

## デザイン方針

- 上品・エレガント。余白を広く、線は細く、装飾は足さない
- **金色は使わない**
- **ライトとダークを切り替えられる。** `S.theme` が `auto`（既定・端末の設定に従う）/ `light` / `dark`。ヘッダーの右から2番目のボタンで切り替える
  - 色は**全部** `:root` と `html[data-theme=dark]` の CSS変数にある。ここ以外に色を直書きしないこと（JSに色リテラルを書くと片方のテーマで読めなくなる）
  - 変数：`--bg` `--card` `--panel` `--rim` `--paper` `--soft` `--line` `--raise` `--acc` `--acc2` `--onacc` `--deep`（濃い影） `--blob1`〜`--blob3` `--hbase` `--hink` `--hmute` `--hrim` `--hsheen` `--hchipbg` `--hok` `--hwarn` `--ink` `--mute` `--faint` `--glass` `--shadow` `--btc` `--eth` `--link` `--other` `--sol` `--trx` `--x1`〜`--x6`（その他のコイン） `--ok` `--warn`
  - `<head>` の先頭にある小さなインラインスクリプトが、CSSより前に `data-theme` を付けて初回のちらつきを防いでいる。消さないこと
  - `applyTheme()` が `<meta name="theme-color">` も書き換える
- **見た目は「カード型・グラデ」**（2026-12-13 にユーザーが選んだ方向。Apple Card／ウォレット風。それまでの白いカード＋小さな英字ラベルは「ダサい」とのことで外した）。CSS は最後の `<style>`（「デザイン「カード型・グラデ」」）で上書きしている
  - **総資産のカードは Assets だけに出す**（2026-12-13 ユーザーの希望。ほかのタブでは邪魔なため）。`show()` が `<html>` に `data-view` を入れ、`html:not([data-view=home])` でカード・1W〜DD の札・お知らせを消す。失敗チップは残す
  - **カードはタップで裏返る**（`#hflip` の中に表 `#hcard` と裏 `#hback`。`flipCard()`）。裏は総資産の推移（`S.history`）を 1W / 1M / 3M / 1Y / ALL（`S.hbd`）で描く（`renderBack()`）。**グラフに触れる・なぞると、その日の日付（曜日つき）と総資産・前の記録からの差が上の大きな数字に出る**（`hbPick()` → `hbMark()`。縦線と丸は `_geo` から置く）。グラフの中のタップでは裏返らない。表に戻すのは右上のボタンかグラフ以外のタップ。金額を伏せているとき・記録が2日分ないときはグラフを出さない。グラフの枠は `touch-action:pan-y` なので縦のスクロールはそのまま
  - 両面とも `.hcard`。`--g1`〜`--g3` は両面で同じ色になるよう `#hflip` に入れる。隠れている面は `inert`
  - **総資産はグラデーションのカード（`#hcard`）**。持っている額の大きいコイン3つの色を `renderTop()` が `--g1`〜`--g3` に入れ、`--hbase`（濃い紺）の上に放射グラデで混ぜる。カードの中の文字は白（`--hink` / `--hmute`）、前日比は小さな丸い札、ドル換算と更新時刻はカードの下端。カードの中では `--ok` / `--warn` を明るい色（`--hok` / `--hwarn`）に差し替えている
  - ほかのカードは半透明の面（`--panel`）に白い縁（`--rim`）と影、角は28px。背景には色のにじみを固定で置く（`body::before` と `--blob1`〜`--blob3`）。重くなるので **`backdrop-filter` は下のタブだけ**
  - `body` の背景は透明（にじみを見せるため）。代わりに `html{background:var(--bg)!important}` で、先頭のインラインスクリプトが入れた背景色をテーマ切り替えのあとまで残さないようにしている（残すとライトでも背景が黒いままになった）
  - 見出し・数字は Inter の太字（600〜700）。Cormorant Garamond は使っていない（ロゴも Inter 800）
  - **コインは丸い印（`coinTok()`）**：記号の大文字を4文字まで（stLINK は LINK）、そのコインの色の淡い丸に載せる。Assets・Unit Prices・Stake の行で使う
  - 主なボタン（`.btn.dark`）と選んだタブの色は `--acc` → `--acc2`（紫→青）。切り替え（Share / Value / Stack・期間）は選んだものが黒（ダークは白）に反転する
  - 1W / 1M / YTD / DD はカードの下に4つ並びのタイル。上がっていれば緑、下がっていれば赤の淡い下地（`.pill.up` / `.pill.dn`）
  - 総資産のカードの下には直近30日の総資産の形を薄く敷く（`sparkSvg()` → `#hspark`）。**金額を伏せているときは出さない**。カードとチャート画面のカードの上を、8秒ごとに光が横切る（`glare`。動きを減らす設定では止まる）
  - **チャート画面の上（コイン名・価格・24h）も、そのコインの色のカード**（`#pxCard`。`renderPrice()` が `--g1` にコインの色を入れる）。価格グラフの線と塗りもそのコインの色。Trend の金額のグラフはアクセント色
  - グラフの塗り（`lineChart()` の `fill`）は上から下へ薄れるグラデ。`<linearGradient>` の id は svg の id ＋番号で分けている（同じページに複数あるため）
  - コインの丸い印はコインの色の玉に白い文字。行のバーは淡い色から濃い色へのグラデ（`<i>` に `--c` で色を渡す）
  - お知らせの左にアクセント色の「i」の札。Stake の「1年で増える見込み」はアクセント色の札。カードの見出しの頭にアクセント色の短い縦線
  - 設定の4分類は、色の付いたアイコンの札（`.gi-hold` / `.gi-plan` / `.gi-look` / `.gi-data`）を頭に付ける
  - ヘッダーのロゴは、BTC・ETH・LINK の色の3つの円が重なった印（Triad＝3つ）＋ TRIAD の文字。円はダークでは screen、ライトでは multiply で重ねる
  - **ホーム画面のアイコンはヘッダーのロゴと同じ3つの円**（`icon-512.png` / `icon-180.png`。2026-12-26 にユーザーの希望で、白地のドーナツから変えた。ダークモードに合わせる）。濃い紺の地に紫と青緑のにじみ、円は screen で重ねて細い縁を付ける。角は丸めず透明にもしない（端末が丸く切り抜く）。円は中央80%の丸の中に収める（Android の切り抜き用）
    - 絵を変えたら、`index.html` の `icon-180.png?v=` の数字を上げる（古い絵がキャッシュから出ないように）
    - iPhone では、追加済みのアイコンは変わらない。追加し直しになるが、**ホーム画面のアプリを消すと中の記録も消える**ので、先にバックアップを取ってもらう
  - **選んだタブは、アクセント色のグラデの丸い下地に白い文字**（`.tabs nav::before` が `--ti` で滑る）
  - **Unit Prices は横にめくる札**（`.upx` の中に `.tick`）。札はそのコインの色が淡くにじむ面で、コインの印・24h の変化（緑／赤の札）・記号・値段。カードの端から端まで使い（`margin:0 -20px`）、`scroll-snap` で1枚ずつ止まる。タップでチャート画面へ（`data-px` はそのまま）。以前の縦の一覧と「すべて見る」は外した
  - Assets の行は1コイン1枚のタイル（`--paper` の面、角20px）。開くと内訳もタイルの中に出る
  - Add Buy の「払った額」のプレビュー（`#bPrev`）は、選んだコインの色のカード（`bPreview()` が `--c` を入れる）
  - Buy Log の行の頭にコインの印
  - **Stake は1銘柄1枚のタイル**（`.sktile`）。行（`.skrow`）と開いた中身（`.skd`）を同じタイルに包む。開いているタイルはアクセント色の縁（`renderStake()` と `[data-sk]` のクリックが `.sktile.open` を付け外しする）。閉じている中身の下の余白は消す（`.skd:not(.open)>.skin`）
  - Rewards の行もコインの印つきのタイル。年ごとの合計も1枚の面
  - **Trend の一覧は1日1枚のタイル**：上の段に日付と「削除」、下の段に金額と前日比の札。タップで開くとアクセント色の縁。日付と金額を横に並べると幅の狭い iPhone で重なったので、2段にしている
  - Yearly は1年1枚のタイルで、増減を大きく
  - ロック画面は、にじんだ背景にすりガラスの札・ロゴ・グラデの「開く」ボタン
  - 引っ張って更新の点はアクセント色。総額を押すとカードごと少し沈む（`:has()` なので別の `<style>` に書いてある）
  - タイルの中の入力欄（Assets の内訳の枚数・Stake の年率）は、タイルと同じ色にならないよう `--card` の下地
  - 下のタブは画面から浮いたすりガラスの帯で、選んだタブに淡い紫の下地が滑る（`--ti`）
  - **iPhone の日付欄（`type=date`）は中身の幅より縮まず、隣の欄に重なっていた**（Add Buy の約定日とコイン）。`-webkit-appearance:none` と `min-width:0` で幅に収めている。外さないこと
- 数字・見出しは Inter、日本語の本文は Noto Sans JP
- **画面のラベルは英字・控えめ**（Assets / Buys / Stake / Trend / Settings、カード見出しも Allocation・Unit Prices など）。説明文と入力欄のラベルは日本語のまま
- スマホ前提。タップ領域は最低 44〜52px
- **更新は引っ張って更新（pull to refresh）。** いちばん上で下に引くと `#ptr` のピルが出て、64px 超えて離すと `refresh(true)` が走る。終わったら「更新しました」／「一部取れませんでした」をひと言出してから戻す。裏で更新が走っていても引ける（`runJobs()` が合流させる）。ヘッダーの更新ボタンはPCと支援技術のために残してある
- **画面全体にかかる touchmove は必ず passive にする。** 止められる形（`passive:false`）にすると、ページのスクロールが毎回その処理を待つことになり、iPhoneでスクロールの出だしが引っかかる。引っ張って更新は、いちばん上で下に引いても `overscroll-behavior` で何も動かないので止める必要がない。横に動かし始めたら引っ張って更新はやめる。止める必要があるのはチャートの枠の中だけ（十字線・めくり）

### 動き

「サクサク動くが、軽すぎない」。押した瞬間はすぐ反応し、離したあとは少し時間をかけて落ち着く。

- 曲線は `--ease`（`cubic-bezier(.2,.8,.2,1)`、終わりにかけて減速）だけ。速さは押した瞬間 0.06秒、戻り・開閉・入りは 0.3〜0.4秒
- ボタンは押すと少し縮む（`scale(.96)`）。行（Assets / Unit Prices / Stake）は見出しの部分だけ薄くなる。**Assets の行は中に入力欄があるので、`:has()` で入力欄を押したときは沈めない**。`:has()` の規則は、効かない端末でほかの規則を道連れにしないよう別に書いてある
- 開閉（Assets の内訳・Stake の内訳）は `grid-template-rows: 0fr → 1fr` で高さを動かす。**描き直さずに `.open` と `inert` を付け替えるだけ**にしてある（描き直すと動きが途切れる）。閉じている内訳は `inert` で触れなくしている
- 画面の切り替えは、画面ごと1枚で動かす（`.view.on`）。タブ同士はその場でふわっと（`vin`）、チャート画面へは右から（`vpush`）、戻るときは左から（`vpop`）。向きは `show()` が `html[data-nav]` に入れる。**fill は `backwards`**（`both` にすると終わったあとも transform が残り、端から引いて戻る動きが効かなくなる）
- タブごとにスクロール位置を覚えている。チャート画面から戻ると、開いたときの場所（Unit Prices）に戻る。今いるタブをもう一度押すといちばん上へ滑らかに戻る
- チャート画面は、左端（24px以内）から右へ引くと戻る。画面が指についてきて、3分の1を超えるか素早く払えば戻る
- 明暗の切り替えは、対応している端末では View Transitions でふわっと入れ替える
- ボタン・タブ・行は長押しで文字選択やメニューが出ないようにしてある（`user-select:none`）。**入力欄を含む要素には付けないこと**（iPhoneで入力できなくなることがある）
- 下のタブの印は `--ti` で選んだ位置へ滑る
- 総資産の数字は前の値から転がる（`setTotal()`）。初回・伏せているとき・動きを減らす設定・裏にあるときは転がさない
- 引っ張って更新は、**引いている間は動きを付けない**（付けると指から遅れてついてきて安っぽく見える）。離したあとだけ戻る動きを付ける
- チャートは、めくった向きから入ってくる（`in-r` / `in-l`）。期間を変えたらその場で入れ替わる（`in`）
- `html` に `overscroll-behavior-y:none`（端で白く伸びない）と `touch-action:manipulation`（ダブルタップの拡大をしない）
- 端末の「動きを減らす」設定では、`prefers-reduced-motion` の規則で全部止まる。**動きを足すときは CSS の animation / transition で書く**こと（JSで動かすものは `setTotal()` のように自分で設定を見る）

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
8. 目標なしでも全画面が使える
9. **ライトとダークの両方**で見た（色を直書きしていないか）
10. `sw.js` を変えたら、キャッシュ名 `CACHE` を上げたか（上げないと古いファイルが残る）
11. 画面ロックを掛けた状態で開き直して、暗証番号で開けることを確かめた（開けなくなると詰む）

export const metadata = {
  title: 'Semantic Directory | Portfolio',
  description: 'ローカル文書の情報探索を、語彙検索・意味検索・原文照合で支援するデスクトップアプリの検証。'
};

export default function Page(){return <main>
<section><p className="eyebrow">CASE STUDY / デスクトップ検証版</p><h1>Semantic Directory</h1><p>文書を探す。根拠をたどる。手元のファイルを情報探索の入口に。</p><p>ファイルの保存場所ではなく、情報の内容と関係性を起点に探索するローカルファーストの情報管理基盤を目指しています。</p>
<div className="detail-demo"><a className="feature-primary" href="/demos/semantic-directory/index.html?v=sd02">合成文書で探索を体験</a><p>ブラウザ版は独立した語彙検索デモです。実ファイルの読み込み・AIモデルの実行・データ送信は行いません。</p><img src="/images/semantic-directory/native-search.png?v=sd02" alt="Linuxのネイティブアプリで合成文書の検索と原文照合を行った画面" width={1440} height={900}/><p>検証版の実画面（LinuxネイティブWebView・合成文書・語彙検索）。</p></div>
<h2>解決したい課題</h2><p>フォルダ階層やファイル名を覚えていなくても、文書の中身から必要な情報を探せるようにする。検索結果を答えとして扱わず、原文のどこが一致したのかまで確認できる設計を目指します。</p>
<h3>AIに答えを任せるのではなく、情報を見つける力を高める</h3><p>生成AIによる回答だけで判断するのではなく、探索・関連資料の発見・原本確認を一つの体験にまとめます。既存のファイルを移動せずに利用する構想です。</p></section>
<section><h2>使い方イメージ</h2><ol><li>「緊急購買」など、知りたい内容を入力する。</li><li>検索結果の文書を選び、該当行と原文を確認する。</li><li>関連カテゴリのボタンを選び、別の文書を探索する。</li><li>検索語を変えるか「すべて表示」で文書一覧に戻る。</li></ol><p>スマートフォンでは、検索結果を選ぶと原文の位置へ移動します。公開デモは架空文書10件を使った語彙一致と共通語による関連表示で、意味検索・自動分類・ファイル登録は製品側の構想または検証機能です。</p><a className="button" href="/demos/semantic-directory/index.html?v=sd02">探索を試す →</a></section>
<section><h2>技術構成</h2><div className="architecture"><div>WebView UI — 検索 / カテゴリ / 原文プレビュー</div><p aria-hidden="true">↓</p><div>Rust / Tauri — デスクトップ操作・ローカルIPC</div><p aria-hidden="true">↓</p><div className="architecture-row"><span>Python — 文書検索・原文照合</span><span>追加ローカルAIモデル — 意味検索</span></div></div>
<p>標準版は語彙検索のみ。AI対応エンジンとローカルモデルを追加すると意味検索・ハイブリッドを選択する設計です。実行時のクラウドAPIを前提としません。</p>
<h3>原文と検索結果を結びつける</h3><p>参照箇所と原本の版を保持し、ファイルが変更された場合は古い結果を除外します。カテゴリの関連表示は共有文書に基づきます。</p>
</section>
<section><h2>検索方式の比較</h2><p>日本語の合成文書60件・評価30問（回答のある24問）を用いて、ローカルの実モデルとの比較を行いました。</p>
<div className="architecture" role="group" aria-label="検索上位10件の再現率"><p>Recall@10（関連文書のうち上位10件で見つかった割合）</p>{[['BM25','68.75%',68.75],['TF-IDF','72.92%',72.92],['Embedding','89.58%',89.58],['Hybrid','93.75%',93.75]].map(([name,value,width])=><div key={name} style={{border:0,padding:'6px 0',textAlign:'left'}}><div style={{display:'flex',justifyContent:'space-between',gap:10,fontWeight:name==='Hybrid'?650:400}}><span>{name}</span><span>{value}</span></div><div aria-hidden="true" style={{height:10,background:'#e8ede8',borderRadius:6,overflow:'hidden'}}><div style={{height:'100%',width:width+'%',background:name==='Hybrid'?'#315f50':'#9bb4ab'}}/></div></div>)}</div>
<p>複合検索は取りこぼしを減らした一方、順位の品質を評価するnDCG@10は意味検索単体が上回りました（0.8400対0.8183）。既観測の合成評価集合での探索的比較であり、実運用での精度保証ではありません。答えのない6問でも全方式が候補を返しました。</p>
<div className="detail-demo"><img src="/images/semantic-directory/hybrid-qa.png?v=sd02" alt="合成文書をAI対応の実Pythonエンジンでハイブリッド検索したブラウザ試験画面" width={1440} height={900}/><p>実AIモデル・AI対応Pythonエンジンを使ったブラウザUI試験（外部通信を遮断）。ネイティブアプリの画面ではありません。</p></div>
</section>
<section><h2>検証範囲と今後</h2><p>Windows / Linuxの標準版インストール、Linuxのネイティブ文書検索と原文確認、AI対応Pythonエンジンのオフライン検索・ブラウザUI試験を確認。正式インストーラーの配布、AI対応版のOS別検証、署名・ライセンス、PDF / Office文書、自動意味分類は別段階です。</p><p><strong>技術:</strong> Rust / Tauri / Python / JavaScript / SQLite（ローカルWeb版） / BM25 / TF-IDF / multilingual-e5-small / RRF</p><h3>将来構想</h3><p>スマートフォンの保存場所を意識しない文書探索、チームのナレッジ管理、MCPやSDKを通じたAIエージェントへの情報提供を検討しています。これらは現時点の公開デモには含まれません。</p></section>
<a href="/#works">← 制作実績へ</a></main>}

const flows = [
  ['日々の管理','家計簿で支出を記録し、月の予算と残額を確認する。'],
  ['生活の計画','目標・必要資金・予定・タスクをまとめ、進捗を確認する。'],
  ['空間設計と購入','Spatial Canvasの配置案を比較し、採用案の必要額と家具候補を取り込む想定を体験する。'],
  ['実績と振り返り','積立と購入の記録をつけ、生活費と目的別資金を区別して残りの計画を見直す。']
];
export default function Page(){return <main>
<section><p className="eyebrow">CASE STUDY / 継続開発中</p><h1>Life Canvas</h1><p>家計・予算・生活目標・予定とタスクを、日々の判断につなぐ生活管理ワークスペース。</p><div className="detail-demo"><a className="feature-primary" href="/demos/life-canvas/index.html?v=lc2">生活管理デモを体験</a><p>月の収支から積立・目標・購入まで、架空データで操作できます。Spatial Canvasとの連携はサンプルによる再現です。口座接続・送金・データ保存はありません。独立したデモであり、本番UIや計算エンジンそのものではありません。</p><img src="/images/life-canvas/demo-cover.jpg?v=lc2" width={1440} height={1000} alt="月の予算・今日の予定・生活目標をまとめたLife Canvasのホーム画面"/></div><h2>プロダクト思想</h2><p>家計簿やタスク管理を単独で終わらせず、生活の目的に必要なお金・モノ・時間・行動をつなぎます。日常の支出を把握しながら、実現したい暮らしに向けて計画を更新できます。</p><div className="architecture"><div>実現したい生活 / Purpose</div><p aria-hidden="true">↓</p><div className="architecture-row"><span>モノ・空間</span><span>家計・資金</span><span>予定・タスク</span></div><p aria-hidden="true">↓</p><div>実績・振り返り → 次の計画</div></div></section>
<section><h2>デモで体験する流れ</h2>{flows.map(([title,story])=><article key={title}><h3>{title}</h3><p>{story}</p></article>)}<h3>Spatial Canvasとの役割分担</h3><p>Spatial Canvasは家具の配置や間取りの検討、Life Canvasはその計画に必要な資金と購入・準備行動を管理する役割です。現在、別製品間での実データ通信や同期はありません。</p><a href="/works/spatial-canvas/">Spatial Canvasの作品詳細</a></section>
<section><h2>設計上の判断</h2><h3>選択肢と必要資金を区別する</h3><p>代替案を無条件に合算せず、未見積・未接続をゼロと区別します。</p><h3>予定と実績を区別する</h3><p>積立予定と実績を区別し、購入と資金出金の二重計上を防ぎます。使用する資金と保存の境界を明確にします。</p><h3>利用者の意思決定を尊重する</h3><p>採用案や行動は利用者が決め、自動決定や暗黙の出金を前提にしません。</p><h2>技術構成</h2><p>React / TypeScript / JavaScript / Cloudflare Workers / D1 / SQLite</p></section>
<section><h2>現行機能と今後の構想</h2><p>本体ではタスク・予定、Wishlist、部屋プラン、予算・目的別資金、購入記録などを管理しています。統合ビューの改善と、Spatial Canvasなど独立した製品との連携を今後検討します。</p><p>学習や技能習得を起点に、教材と学習計画をつなぐ体験も将来構想です。</p></section><a href="/#works">← 制作実績へ</a></main>}

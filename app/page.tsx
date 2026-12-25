import Link from 'next/link';
export default function Home(){return <main className="portfolio-home">
  <section className="home-intro">
    <p className="eyebrow">HOHETO116 / PORTFOLIO</p>
    <h1>暮らしの課題を、<br className="home-break"/>使えるプロダクトへ。</h1>
    <p>Software Engineer · Backend Engineering × AI-assisted Product Development</p>
    <div className="home-intro-links"><a href="#works">作品を見る</a><a href="#experience">実務経験</a></div>
  </section>
  <section id="works" className="home-works">
    <h2>個人開発プロダクト</h2>
    <div className="home-work-grid">
      <article className="home-work-card" data-product="spatial-canvas">
        <Link href="/works/spatial-canvas/" className="work-cover" aria-label="Spatial Canvasの作品詳細">
          <img src="/images/spatial-canvas/demo-3d.jpg?v=616ff2b" alt="Spatial Canvasの合成サンプルの立体配置" width={1440} height={900}/>
        </Link>
        <div className="work-card-copy">
          <p className="eyebrow">操作デモ公開</p>
          <h3>Spatial Canvas</h3>
          <p>2D・3Dで家具を配置し、人物目線で動線や使い心地を確認。商品候補と購入予定額も比較できます。</p>
          <div className="work-card-actions"><a className="feature-primary" href="/demos/spatial-canvas/index.html?v=req24-20261222">デモを体験する</a><Link href="/works/spatial-canvas/">作品詳細</Link></div>
          <small>登録不要 · 合成サンプル · ブラウザー内保存</small>
        </div>
      </article>
      <article className="home-work-card" data-product="engineering-simulator">
        <Link href="/works/engineering-simulator/" className="work-cover" aria-label="Engineering Simulatorの作品詳細">
          <img src="/images/engineering-simulator/demo-chat.png?v=es2" alt="架空の業務依頼について経理担当と相談し、資料を確認するEngineering Simulatorのデモ" width={1440} height={1000}/>
        </Link>
        <div className="work-card-copy">
          <p className="eyebrow">体験デモ公開 · 本体開発中</p>
          <h3>Engineering Simulator</h3>
          <p>仮想企業で、要件ヒアリングから計画・レビュー・納品まで。実務に近い判断と対話を体験する。</p>
          <div className="work-card-actions"><a className="feature-primary" href="/demos/engineering-simulator/index.html?v=es3">業務体験デモ</a><Link href="/works/engineering-simulator/">作品詳細</Link></div>
          <small>架空の業務 · 固定応答 · 実AI・正式採点なし</small>
        </div>
      </article>
      <article className="home-work-card" data-product="household-finance">
        <Link href="/works/household-finance/" className="work-cover" aria-label="Household Financeの作品詳細">
          <img src="/images/household-finance/demo-cover.jpg?v=70cece3" alt="架空の月次精算額と計算内訳を表示したHousehold Financeの説明用デモ" width={1120} height={720}/>
        </Link>
        <div className="work-card-copy">
          <p className="eyebrow">実運用型プロダクト</p>
          <h3>Household Finance</h3>
          <p>LINEとWebをつなぎ、日々の家計入力から月次精算・確定までを効率化。</p>
          <div className="work-card-actions"><a className="feature-primary" href="/demos/household-finance/index.html?v=70cece3">説明用デモを見る</a><Link href="/works/household-finance/">作品詳細</Link></div>
          <small>架空データによる静的再現 · 本番非接続</small>
        </div>
      </article>
      <article className="home-work-card" data-product="adaptive-workspace">
        <Link href="/works/adaptive-workspace/" className="work-cover" aria-label="Adaptive Workspaceの作品詳細">
          <img src="/images/adaptive-workspace/demo-studio.png?v=aw4" alt="休暇の指示から勤怠一覧と申請フォームを組み合わせるAdaptive Workspaceの作業面" width={1440} height={1000}/>
        </Link>
        <div className="work-card-copy">
          <p className="eyebrow">操作デモ公開 · 本体PoC</p>
          <h3>Adaptive Workspace</h3>
          <p>利用者の指示・業務状態・フローから登録済みの業務コンポーネントを組み合わせ、画面を動的に構成する汎用業務UIフレームワーク。</p>
          <div className="work-card-actions"><a className="feature-primary" href="/demos/adaptive-workspace/index.html?v=aw4">UI構成デモを体験</a><Link href="/works/adaptive-workspace/">作品詳細</Link></div>
          <small>架空データ · ルールベース提案 · 実AI非接続</small>
        </div>
      </article>
      <article className="home-work-card" data-product="life-canvas">
        <Link href="/works/life-canvas/" className="work-cover" aria-label="Life Canvasの作品詳細">
          <img src="/images/life-canvas/demo-cover.jpg?v=lc2" alt="月の予算・予定・生活目標をまとめたLife Canvasのホーム画面" width={1440} height={1000}/>
        </Link>
        <div className="work-card-copy">
          <p className="eyebrow">継続開発中</p>
          <h3>Life Canvas</h3>
          <p>家計・予算・目標・タスクを一つの生活計画に。空間設計から購入準備にもつなぐ。</p>
          <div className="work-card-actions"><a className="feature-primary" href="/demos/life-canvas/index.html?v=lc2">コンセプトデモを体験</a><Link href="/works/life-canvas/">作品詳細</Link></div>
          <small>独立した操作デモ · データ保存・送信なし</small>
        </div>
      </article>
      <article className="home-work-card" data-product="semantic-directory">
        <Link href="/works/semantic-directory/" className="work-cover" aria-label="Semantic Directoryの作品詳細">
          <img src="/images/semantic-directory/native-search.png?v=sd02" alt="Semantic DirectoryのLinux検証版で合成文書を検索し、原文の該当箇所を表示" width={1440} height={900}/>
        </Link>
        <div className="work-card-copy">
          <p className="eyebrow">デスクトップ検証版 · 操作デモ</p>
          <h3>Semantic Directory</h3>
          <p>ファイルの保存場所を意識せず、情報の意味とつながりから探索するグラフ型ディレクトリ。同じ原本へ複数のカテゴリからたどり着けます。</p>
          <div className="work-card-actions"><a className="feature-primary" href="/demos/semantic-directory/index.html?v=sd03">探索デモを体験</a><Link href="/works/semantic-directory/">作品詳細</Link></div>
          <small>Rust / Tauri / Python · 操作できる情報の地図</small>
        </div>
      </article>
    </div>
  </section>
  <section className="home-profile"><h2>開発者について</h2><p>10年以上の実務経験を持つソフトウェアエンジニアです。約10年のJava経験を中心に、バックエンド開発、クラウド基盤、新規プロダクト開発、生成AIの業務導入に携わってきました。</p><p>開発者・プロジェクトリーダーとして、企画・技術選定から実装、リリース、運用改善まで取り組んできたことを強みとしています。</p></section>
  <section id="experience"><h2>実務経験</h2><div className="grid three">{[['Engineering','Javaを中心とした業務システム開発、クラウド基盤構築・移行、既存技術の更新、ETL・データ連携、運用保守。'],['Product Development','企画、PoC、技術選定、要件定義から実装・リリース・運用までの経験。'],['AI & Innovation','生成AIを活用した業務改善、RAGシステム導入、MCPの技術検証、AIコーディングによる開発。'],['Leadership','開発チームのリード、進捗・品質管理、業務部門・ベンダーとの調整。']].map(([title,body])=><article key={title}><h3>{title}</h3><p>{body}</p></article>)}</div><Link href="/experience/">職務経歴の概要 →</Link></section><section id="skills"><h2>技術スキル</h2><h3>実務経験</h3><p className="tags">{['Java（約10年）','Spring','Struts','HTML（8年）','JavaScript（8年）','Linux（6年）','PostgreSQL（6年）','Oracle','Snowflake（2年）','Azure（3年）','AWS（約2〜3年）','ASTERIA（6年）','GeneXus（2〜3年）','Git（6年）','GitLab','Bitbucket','AWS CodeCommit','Cursor（1年）','Claude Code（6ヶ月）','PHP','Python'].map(s=><span key={s}>{s}</span>)}</p><h3>実務プロジェクトでの関連技術</h3><p className="tags">{['Angular','Azure OpenAI','RAG','MCP','ThoughtSpot'].map(s=><span key={s}>{s}</span>)}</p><h3>実務・個人開発を含む経験</h3><p className="tags"><span>React・Next.js（1〜2年）</span></p><h3>個人開発</h3><p className="tags">{['React','TypeScript','JavaScript','Node.js','Hono','Cloudflare Workers','D1','R2','SQLite','GitHub','Codex','Rust','Tauri','Next.js（本サイト）'].map(s=><span key={s}>{s}</span>)}</p><h3>資格</h3><p>基本情報技術者 / 応用情報技術者</p></section><section><h2>開発に対する考え方</h2><p>技術ではなく課題と目的を起点にする。設計意図と判断基準を明確にし、AIを活用しながら開発者自身が品質に責任を持つ。実際に使えるものを作り、継続的に改善する。</p></section></main>}


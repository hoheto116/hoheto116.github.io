import Link from 'next/link';

const demo = '/demos/spatial-canvas/index.html?v=commerce-407d969';
const image = '/images/spatial-canvas/';

export default function SpatialCanvasPage() {
  return <main>
    <section className="hero">
      <p className="eyebrow">CASE STUDY / INTERACTIVE DEMO</p>
      <h1>Spatial Canvas<span>家具を置き、暮らしを試し、購入を決める。</span></h1>
      <p>間取りをもとに家具を自由に配置し、3Dで空間を体験しながら、商品候補と購入予算を比較する生活空間設計アプリです。</p>
      <a className="feature-primary" href={demo}>操作デモを開く</a>
      <p>PC・スマートフォン対応 · 登録不要 · 合成サンプルで体験できます。</p>
      <div className="screen-grid" aria-label="家具配置と3Dでの空間確認">
        <figure><img src={image+'portfolio-living-2d.png'} alt="ソファ、ローテーブル、テレビ台などを配置したリビングの2D画面" width={1440} height={900} style={{width:'100%',height:'auto'}}/><figcaption>2D配置 — 部屋の寸法と家具の位置関係を確認。</figcaption></figure>
        <figure><img src={image+'portfolio-living-3d.png'} alt="同じリビングの家具配置を3Dで表示" width={1440} height={900} style={{width:'100%',height:'auto'}}/><figcaption>3D表示 — 上から家具の立体形状と配置を確認。</figcaption></figure>
      </div>
    </section>
    <section>
      <h2>コンセプト</h2>
      <p>暮らしの空間づくりでは、家具の寸法、レイアウト、商品、購入予算を別々に検討する必要があります。Spatial Canvasは、それらをひとつの空間モデルで管理し、購入前に「この部屋でどう暮らせるか」を試せる体験を目指します。</p>
      <h2>想定の使い方</h2>
      <h3>1. 部屋に家具を配置する</h3>
      <p>検討中の物件を不動産サイトで探し、間取りを手で登録／選択。家具ライブラリからドラッグ＆ドロップで配置。配置後に家具を選び、タイプや色をプレビュー付きの設定から変更。ハンドルで幅・奥行きや向きを調整し、干渉を確認できます。スマートフォンではカテゴリ別パレットからタップでも追加できます。テレビをテレビ台に載せ、ドア・窓・コンセントを壁面に配置して、家具との位置関係を検討できます。</p>
      <div className="screen-grid" aria-label="スマートフォンで家具を配置">
        <figure style={{maxWidth:300,marginInline:'auto'}}><img src={image+'portfolio-mobile-catalog.png'} alt="スマートフォンで家電と照明の家具パレットを開いた実画面" width={390} height={844} style={{width:'100%',height:'auto'}}/><figcaption>カテゴリから家具を選ぶ。</figcaption></figure>
        <figure style={{maxWidth:300,marginInline:'auto'}}><img src={image+'portfolio-mobile-selection.png'} alt="家具を選択し回転・詳細・削除を操作できる2D画面" width={390} height={844} style={{width:'100%',height:'auto'}}/><figcaption>選択枠からサイズや位置を調整。</figcaption></figure>
      </div>
      <h3>2. 人の目線で暮らしを試す</h3>
      <p>人型を部屋に置いて歩行モードへ。後ろから・上から・一人称の視点で家具の間を移動し、椅子やソファに座る、ベッドや十分な長さのソファに寝る、ロフトベッドのはしごを登る、入口付近に家族を呼び荷物を置く、離れたドアを開閉するなどの動作を試せます。体格は人物アイコンとスライダーで調整。目線モードでも画面上の家具を直接タップして、タイプ・色・幅・奥行き・向きを編集し、選択した家具のショップ検索もその場で開けます。PCはキーボードとマウス、スマートフォンは移動パッドとスワイプで操作できます。</p>
      <div className="screen-grid" aria-label="3D空間の人物目線">
        <figure style={{maxWidth:300,marginInline:'auto'}}><img src={image+'portfolio-mobile-tps.png'} alt="三人称視点で人物と部屋を確認するスマートフォンの3D画面" width={780} height={1688} style={{width:'100%',height:'auto'}}/><figcaption>後ろから — 人物と家具の位置関係。</figcaption></figure>
        <figure style={{maxWidth:300,marginInline:'auto'}}><img src={image+'portfolio-mobile-household.png'} alt="上からの視点で家族を呼び、同じ空間の3人と家具を確認したスマートフォン画面" width={780} height={1688} style={{width:'100%',height:'auto'}}/><figcaption>上から — 家族の動きと家具の位置関係を確認。</figcaption></figure>
      </div>
      <h3>3. 商品候補と購入費用を比較する</h3>
      <p>検討中の家具に合わせてショップ検索を開き、気になった商品を候補に登録します。マイセットで購入予定・所有済みの家具と予算をまとめて管理し、配置案ごとに比較できます。物件・家具の検討場面に合わせた外部リンクは、広告・アフィリエイト連携を想定した通常の検索リンクです。</p>
      <a className="button" href={demo}>自分で操作してみる →</a>
    </section>
    <section>
      <h2>技術スタック</h2>
      <p>JavaScript / SVG / Three.js（WebGL） / IndexedDB / Node.js / Playwright / GitHub Actions / GitHub Pages</p>
      <h3>共通の空間モデル</h3>
      <p>整数ミリメートル単位の座標・寸法を正本に、2D編集・3D表示・人物移動・干渉判定を分離。描画方式を切り替えても配置データは変わらず、WebGLが利用できない環境では簡易表示へ切り替えられます。</p>
      <h3>版管理とローカル保存</h3>
      <p>配置案と商品候補の版を保持し、元案を保ったまま比較・分岐できる設計です。ブラウザー内のIndexedDBに明示保存し、編集操作はUndo/Redoに対応しています。</p>
      <div className="architecture"><div className="architecture-row"><span>SVG / 2D編集</span><span>Three.js / 3D・目線</span></div><p>↓ 共通データモデル ↓</p><div>空間判定・商品比較・版管理</div><p>↓ 明示保存 ↓</p><div>IndexedDB（ブラウザー内）</div></div>
      <h3>外部サービス連携の基盤</h3>
      <p>物件・家具の探索導線と提供先を共通モジュールで管理。未提携の通常リンクとして表示し、間取りや家族情報は外部に送信しません。広告枠の表示とリンク操作は一時的な診断用カウンターで確認できます。</p>
      <h3>設計・開発</h3>
      <p>プロダクト企画、空間モデル・操作体験の設計、要件と受入条件の策定を行い、AIを用いて実装と検証を支援しています。自動テストで幾何判定、編集操作、保存復元、PC・スマートフォンの画面を確認しています。</p>
    </section>
    <section>
      <h2>拡張計画</h2>
      <ul>
        <li><strong>商品探索・購入支援：</strong>寸法・予算に合う商品候補を探し、比較から購入計画につなげる。</li>
        <li><strong>空間表現の発展：</strong>家具・建具の種類と材質表現、生活動作を充実させ、より具体的な暮らしを試せるようにする。</li>
        <li><strong>住まい全体への拡張：</strong>複数の部屋と部屋間移動、端末間同期。</li>
        <li><strong>AI・生活設計との連携：</strong>画像からの配置案提案、Life Canvasと連携した購入予算の計画。</li>
      </ul>
      <p>公開デモは合成サンプル・端末内保存型です。不動産サイト・ショップ検索は外部サイトへの通常リンクです。自動商品取得・購入・広告配信・クラウド同期は対象外です。家具形状、人体、ドアの開閉角度は近似であり、実物の適合や施工可否を保証するものではありません。実際の住所や個人情報は入力しないでください。 <a href="/demos/spatial-canvas/about.html">データと外部リンクについて</a></p>
      <a className="button" href={demo}>操作デモを開く →</a>
    </section>
    <Link href="/#works">← 制作実績へ</Link>
  </main>;
}

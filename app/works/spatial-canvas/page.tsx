import Link from 'next/link';

const demo = '/demos/spatial-canvas/index.html';

export default function SpatialCanvasPage() {
  return <main>
    <section className="hero">
      <p className="eyebrow">CASE STUDY / INTERACTIVE DEMO</p>
      <h1>Spatial Canvas<span>暮らしの空間を、家具配置から購入計画まで設計する。</span></h1>
      <p>部屋の寸法をもとに家具を配置し、複数のレイアウトと商品候補、購入予定額を比較できるWebアプリです。</p>
      <a className="button" href={demo}>操作デモを開く →</a>
      <p>合成サンプルを使用したローカル保存型のデモです。アカウント登録は不要です。実際の住所や個人情報は入力しないでください。</p>
    </section>
    <section>
      <h2>開発背景</h2>
      <p>家具の購入を検討する際、間取り、家具の寸法、候補商品、予算を別々に管理すると、配置案を比較しにくくなります。空間の設計と商品選びを同じモデルで扱い、試行錯誤の過程を残すことを目指しました。</p>
      <h2>デモの体験方法</h2>
      <ol>
        <li>「仕事案」でデスクをドラッグし、2Dから3Dへ切り替える。</li>
        <li>「商品・セット」でマイセットと配置案を複製する。</li>
        <li>商品候補を変更し、元の案と購入予定額を比較する。</li>
      </ol>
      <p>デモ内の操作で、合成サンプルに戻すことができます。</p>
    </section>
    <section>
      <h2>技術的な工夫</h2>
      <h3>共通の空間モデル</h3>
      <p>整数ミリメートル単位の座標と寸法を2D、アイソメ3D、配置検証で共通化しています。凹形の境界、家具同士の干渉、天井・開口との関係を検討できます。</p>
      <h3>元の設計を保持する版管理</h3>
      <p>配置案と商品候補の版を保持し、商品寸法を反映した派生案でも元案を残せる設計です。価格が未入力の場合と0円の場合を区別します。</p>
      <h3>サーバーを必要としないデモ</h3>
      <p>ブラウザー標準のJavaScript、SVG、IndexedDBを使用し、合成サンプルで独立して操作できる形にしています。</p>
      <div className="architecture"><div className="architecture-row"><span>2D平面図 / アイソメ3D</span><span>商品・セット比較</span></div><p>↓ 共通データモデル ↓</p><div>空間判定・版管理・価格集計</div><p>↓ 明示保存 ↓</p><div>IndexedDB（ブラウザー内）</div></div>
    </section>
    <section>
      <h2>設計とAI活用</h2>
      <p>複数の間取り・配置案、手動の商品登録、独立利用を維持する方針を開発者の要件として記録しています。Codex向け作業指針には要件ID・変更・受入条件・テストを対応づけるルールを設けています。個々の技術手法の発案や実装支援の帰属は確認できる記録の範囲で区別します。</p>
      <h2>公開デモの範囲</h2>
      <p>現在のデモは部屋と家具の配置、価格比較、端末内保存に対応しています。クラウド同期は開発途中であり、AI画像解析、外部商品探索、Life Canvas連携はこのデモの対象外です。施工可否や耐荷重の適合を保証するものではありません。</p>
      <a className="button" href={demo}>操作デモを開く →</a>
    </section>
    <Link href="/#works">← 制作実績へ</Link>
  </main>;
}

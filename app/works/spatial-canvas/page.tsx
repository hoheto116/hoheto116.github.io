import Link from 'next/link';

const demo = '/demos/spatial-canvas/index.html';

export default function SpatialCanvasPage() {
  return <main>
    <section className="hero">
      <p className="eyebrow">CASE STUDY / INTERACTIVE DEMO</p>
      <h1>Spatial Canvas<span>暮らしの空間を、家具配置から購入計画まで設計する。</span></h1>
      <p>部屋の寸法をもとに家具を配置し、複数のレイアウトと商品候補、購入予定額を比較できるWebアプリです。</p>
      <div className="screen-grid" aria-label="デモのサンプル画面">
        <figure>
          <img src="/images/spatial-canvas/demo-2d.jpg" alt="合成サンプルに椅子とソファを追加した2D編集例" width={1440} height={900} style={{ width: '100%', height: 'auto' }} />
          <figcaption>2D — 家具を配置した合成サンプルの編集例。</figcaption>
        </figure>
        <figure>
          <img src="/images/spatial-canvas/demo-3d.jpg" alt="同じ合成編集例をアイソメ3Dで表示した画面" width={1440} height={900} style={{ width: '100%', height: 'auto' }} />
          <figcaption>3D — 同じ配置案を立体表示で確認する。</figcaption>
        </figure>
      </div>
      <a className="button" href={demo}>操作デモを開く →</a>
      <p>合成サンプルを使用したローカル保存型のデモです。アカウント登録は不要です。実際の住所や個人情報は入力しないでください。</p>
    </section>
    <section>
      <h2>開発背景</h2>
      <p>家具の購入を検討する際、間取り、家具の寸法、候補商品、予算を別々に管理すると、配置案を比較しにくくなります。空間の設計と商品選びを同じモデルで扱い、試行錯誤の過程を残すことを目指しました。</p>
      <h2>PC・スマートフォン共通のキャンバス編集</h2>
      <p>キャンバスを中心に、間取り・案、家具、商品、マイセット、予算を必要なときだけ開く構成です。PCは上部ツールバーとサイドパネル、スマートフォンの縦向きは下部ツールバーと開閉式パネルを使います。</p>
      <div className="screen-grid" aria-label="スマートフォンでの操作例">
        <figure style={{ maxWidth: 300, marginInline: 'auto' }}>
          <img src="/images/spatial-canvas/demo-mobile-tools.jpg" alt="間取りを表示したまま家具ツールを開くスマートフォン画面" width={390} height={844} style={{ width: '100%', height: 'auto' }} />
          <figcaption>家具 — 一覧から選び、床面をタップして配置。</figcaption>
        </figure>
        <figure style={{ maxWidth: 300, marginInline: 'auto' }}>
          <img src="/images/spatial-canvas/demo-mobile-details.jpg" alt="家具を選択し設定パネルを開いたスマートフォン画面" width={390} height={844} style={{ width: '100%', height: 'auto' }} />
          <figcaption>詳細 — 家具を選び、寸法や位置を編集。</figcaption>
        </figure>
      </div>
      <h2>デモの体験方法</h2>
      <ol>
        <li>「家具」から椅子などを選び、床面をタップまたはクリックして配置する。</li>
        <li>家具をドラッグし、2D／3Dを切り替える。選択した家具は「詳細」で寸法・位置などを設定できる。</li>
        <li>「マイセット」で配置案を複製し、「商品」で候補を変更、「予算」でセット単位の予算と購入予定の既知小計を比較する。</li>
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
      <p>複数の間取り・配置案、手動の商品登録、独立利用を維持する方針に加え、PCとスマートフォンに共通するキャンバス中心の編集体験は開発者の提案・判断を起点にしています。AIによる実装支援でUIを改修し、既存機能とマウス・タッチ操作を自動検証しました。Codex向け作業指針には要件ID・変更・受入条件・テストを対応づけるルールを設けています。個々の技術手法の発案や実装支援の帰属は確認できる記録の範囲で区別します。</p>
      <h2>今後の発展構想</h2>
      <p>現在の配置・商品候補・マイセットの仕組みを、空間設計から購入意思決定、暮らしの予算計画までつなぐプロダクトへ発展させたいと考えています。</p>
      <h3>家具ごとの予算と具体的な商品への置き換え</h3>
      <p>抽象的な家具スロットに購入予定額の上限や複数の商品候補を持たせ、具体的な商品に入れ替えた場合の寸法・価格・配置への影響を比較する。既存の手動商品登録と購入予定額集計を拡張し、家具単位の予算配分と購入判断を支援する構想です。</p>
      <h3>マイセット単位の購入計画</h3>
      <p>家具と採用商品をマイセットとしてまとめ、部屋や目的別に複数案を比較し、購入時期や優先順位まで管理できる形を検討しています。</p>
      <h3>Life Canvasとの連携</h3>
      <p>将来的にはLife Canvasの生活・予算計画と連携し、家具の購入計画を予算枠へ反映することを目指します。空間設計上の選択と生活全体の支出計画を往復できる体験を構想しています。</p>
      <p>これらは今後の拡張構想です。現在のデモで利用できるのは手動の商品候補・マイセット比較・購入予定額集計などのローカル機能で、家具単位の詳細予算管理、購入時期・優先順位管理、Life Canvasとの連携は未実装・未検証です。</p>
      <h2>公開デモの範囲</h2>
      <p>現在のデモは部屋と家具の配置、価格比較、端末内保存に対応しています。クラウド同期は開発途中であり、AI画像解析、外部商品探索、Life Canvas連携はこのデモの対象外です。施工可否や耐荷重の適合を保証するものではありません。</p>
      <a className="button" href={demo}>操作デモを開く →</a>
    </section>
    <Link href="/#works">← 制作実績へ</Link>
  </main>;
}

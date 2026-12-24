import Link from 'next/link';

const demo = '/demos/spatial-canvas/index.html?v=immersive-2378435&experimentalThree=1';

export default function SpatialCanvasPage() {
  return <main>
    <section className="hero">
      <p className="eyebrow">CASE STUDY / INTERACTIVE DEMO</p>
      <h1>Spatial Canvas<span>暮らしの空間を、家具配置から購入計画まで設計する。</span></h1>
      <p>部屋の寸法をもとに家具を配置し、複数のレイアウトと商品候補、購入予定額を比較し、人の目線で動線を検討できるWebアプリです。</p>
      <a className="feature-primary" href={demo}>操作デモを開く</a>
      <p>Phase 4 品質確認版 · 合成サンプル・登録不要 · 個人情報を入力しないでください。</p>
      <div className="screen-grid" aria-label="従来版のサンプル画面">
        <figure>
          <img src="/images/spatial-canvas/demo-2d.jpg?v=616ff2b" alt="合成サンプルに椅子とソファを追加した2D編集例" width={1440} height={900} style={{ width: '100%', height: 'auto' }} />
          <figcaption>2D — 家具を配置した合成サンプルの編集例。</figcaption>
        </figure>
        <figure>
          <img src="/images/spatial-canvas/demo-3d.jpg?v=616ff2b" alt="同じ合成編集例を3Dで表示した画面" width={1440} height={900} style={{ width: '100%', height: 'auto' }} />
          <figcaption>3D — 同じ配置案を立体表示。回転モードで部屋全体を見回せる。</figcaption>
        </figure>
      </div>
      <a className="button" href={demo}>操作デモを開く →</a>
      <p>合成サンプルを使用したローカル保存型のデモです。アカウント登録は不要です。実際の住所や個人情報は入力しないでください。</p>
    </section>
    <section>
      <h2>開発背景</h2>
      <p>家具の購入を検討する際、間取り、家具の寸法、候補商品、予算を別々に管理すると、配置案を比較しにくくなります。空間の設計と商品選びを同じモデルで扱い、試行錯誤の過程を残すことを目指しました。</p>
      <h2>PC・スマートフォン共通のキャンバス編集</h2>
      <p>キャンバスを中心に、間取り・案、家具、商品、マイセット、予算、動線を必要なときだけ開く構成です。説明を折りたたんでキャンバスを広く保ち、拡大モードも用意しました。PCは上部ツールバーとサイドパネル、スマートフォンの縦向きは下部ツールバーと開閉式パネルを使います。</p>
      <div className="screen-grid" aria-label="スマートフォンでの操作例">
        <figure style={{ maxWidth: 300, marginInline: 'auto' }}>
          <img src="/images/spatial-canvas/demo-mobile-tools.jpg?v=3f80d1f" alt="間取りを表示したまま家具ツールを開くスマートフォン画面" width={390} height={844} style={{ width: '100%', height: 'auto' }} />
          <figcaption>家具 — 一覧から床面へドラッグして配置。タップ操作も可能。</figcaption>
        </figure>
        <figure style={{ maxWidth: 300, marginInline: 'auto' }}>
          <img src="/images/spatial-canvas/demo-mobile-details.jpg?v=3f80d1f" alt="家具を選択し設定パネルを開いたスマートフォン画面" width={390} height={844} style={{ width: '100%', height: 'auto' }} />
          <figcaption>詳細 — 数値入力でも寸法や位置を編集できる。</figcaption>
        </figure>
      </div>
      <h2>2Dの動線確認と人物目線</h2>
      <p>右上の人型を床面へドラッグすると、3D歩行専用画面が開きます。3Dを画面いっぱいに表示し、家族・終了・移動パッドなどの操作は半透明で重ねます。初期視点は後ろから。下部の「目線切替」で後ろから・上から・一人称視点を循環し、同じ3Dキャンバスで位置と向きを保ちます。スマートフォンではパッドの前後で前進・後退し、前後寄りの斜めでは向きを保って移動します。左右寄りの入力は押している間その場で旋回します。もう一方の指で画面をスワイプして見回せます。PCではWASDの同時押しとマウス視点で移動・見回しができます。身体幅・身長・目線の高さを設定でき、人物は家具や購入予算には加算されません。</p>
      <div className="screen-grid" aria-label="従来版の人物移動の操作例">
        <figure style={{ maxWidth: 300, marginInline: 'auto' }}>
          <img src="/images/spatial-canvas/demo-mobile-walk-2d.jpg?v=3f80d1f" alt="スマートフォンの歩行専用2D画面と独立した移動操作領域" width={390} height={844} style={{ width: '100%', height: 'auto' }} />
          <figcaption>従来版の2D動線画面。</figcaption>
        </figure>
        <figure style={{ maxWidth: 300, marginInline: 'auto' }}>
          <img src="/images/spatial-canvas/demo-mobile-walk-fps.jpg?v=req24-20261222" alt="人物目線の簡易3D画面、左下の移動スティックと右下のミニマップ" width={390} height={844} style={{ width: '100%', height: 'auto' }} />
          <figcaption>従来版の一人称視点と移動パッド。</figcaption>
        </figure>
      </div>
      <h2>部屋の中で暮らす体験</h2>
      <p>目線切替で後ろから・上から・一人称視点を選べます。椅子・ベッドに近づくと座る・寝るアクション、空いた床では寝転ぶアクションを実行できます。寝転び状態では左右の専用ボタン、PCのA/Dまたは左右矢印で転がれます。「家族」から成人・子どもの人数を指定し、同じ3D空間に人物を呼んで、互いと家具を避けながら移動する様子も確認できます。配置案には影響しません。TPSカメラが壁などに干渉する狭い位置はFPSに戻ります。</p>
      <div className="screen-grid" aria-label="三人称と姿勢の体験例">
        <figure style={{maxWidth:300,marginInline:'auto'}}><img src="/images/spatial-canvas/demo-mobile-tps.jpg?v=req24-20261222" alt="人物の後ろから部屋を確認する三人称表示" width={390} height={844} style={{width:'100%',height:'auto'}}/><figcaption>従来版の三人称視点 — 人物と家具の位置関係を確認。</figcaption></figure>
        <figure><img src="/images/spatial-canvas/demo-furniture-overlap.jpg?v=616ff2b" alt="机の下にラグを敷き椅子を配置した合成サンプルの検証画面" width={1440} height={900} style={{width:'100%',height:'auto'}}/><figcaption>配置検証 — ラグと家具の重なり、椅子の引き出し例。</figcaption></figure>
      </div>
      <p>抽象家具の机と椅子は脚・天板・座面・背もたれに分けて干渉を検証し、選択した椅子の詳細から収納・引き出しを試せます。薄いラグ／マットは家具の下に敷けます。抽象モデルで可能な場合も、実物の構造・段差・安定性は未確認と表示します。</p>
      <p>机は天板と脚、ベッドは枠・マットレス・掛け布団・枕を描画します。家具は実商品ではなく抽象形状で、未知寸法には仮寸法を使用します。動線は単一室内の簡易検討機能で、実際の通行可否や施工・バリアフリー適合を保証しません。</p>
      <h2>デモの体験方法</h2>
      <ol>
        <li>「家具」から椅子などを床面へドラッグして配置する。配置前の実寸プレビューと干渉表示で確認できる。タップ・クリックでも配置可能。</li>
        <li>家具をドラッグし、2Dでは選択枠のハンドルで回転・サイズ変更（採用商品の実寸は固定）。数値入力も可能。選択バーの「削除」で家具を除き、Undo/Redoで編集を戻せる。3Dの「回転」に切り替えてドラッグすると、部屋を見回せる。</li>
        <li>右上の人型を床面へドラッグする（タップでも開始位置を指定可）。専用画面の「目線切替」で後ろから・上から・一人称視点を順に確認する。3Dではスマートフォンの前後移動・左右旋回パッドと画面スワイプ、PCのWASDと「マウス視点」（Escで解除）で操作する。上からの視点ではパッドまたは矢印キーで歩く。「家族」で成人・子どもの人数を選び、同じ部屋に呼べる。「目線切替」と、利用可能な姿勢アクションも試してから、右上の×で配置編集に戻る。</li>
        <li>「マイセット」で配置案を複製し、「商品」で候補を変更、「予算」でセット単位の予算と購入予定の既知小計を比較する。</li>
      </ol>
      <p>デモ内の操作で、合成サンプルに戻すことができます。</p>
    </section>
    <section>
      <h2>技術的な工夫</h2>
      <h3>共通の空間モデル</h3>
      <p>整数ミリメートル単位の座標と寸法を2D、回転可能な3D、人物目線、配置検証で共通化しています。凹形の境界、家具同士の干渉、天井・開口との関係を検討できます。</p>
      <h3>移動する人物と空間の干渉判定</h3>
      <p>身体幅を円で近似し、壁線分や家具の回転・高さを考慮した占有箱との干渉を判定します。同じ座標を人物目線と2Dで共有し、短いステップに分割して家具や壁のすり抜けを抑えます。人物の状態は一時的な探索用で保存データには含めません。</p>
      <h3>元の設計を保持する版管理</h3>
      <p>配置案と商品候補の版を保持し、商品寸法を反映した派生案でも元案を残せる設計です。価格が未入力の場合と0円の場合を区別します。</p>
      <h3>サーバーを必要としないデモ</h3>
      <p>JavaScript、SVG、Three.js、IndexedDBを使用し、合成サンプルで独立して操作できる形にしています。</p>
      <div className="architecture"><div className="architecture-row"><span>2D / 回転3D / 人物目線</span><span>商品・セット比較</span></div><p>↓ 共通データモデル ↓</p><div>空間判定・版管理・価格集計</div><p>↓ 明示保存 ↓</p><div>IndexedDB（ブラウザー内）</div></div>
    </section>
    <section>
      <h2>設計とAI活用</h2>
      <p>複数の間取り・配置案、手動の商品登録、独立利用を維持する方針に加え、PCとスマートフォンに共通するキャンバス中心の編集体験、部屋全体を回転して確認する機能、2Dの人型と3Dの一人称視点を使った動線確認、人型のドラッグ配置、歩行専用画面とミニマップ、ゲーム風の3D歩行操作（前後移動・左右旋回ジョイスティックとWASD・マウス）、FPS/TPS、姿勢アクション、家具の意図的な重なりは開発者の提案・判断を起点にしています。AIによる実装支援でUIを改修し、既存機能とマウス・タッチ操作を自動検証しました。Codex向け作業指針には要件ID・変更・受入条件・テストを対応づけるルールを設けています。個々の技術手法の発案や実装支援の帰属は確認できる記録の範囲で区別します。</p>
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
      <p>現在のデモは部屋と家具の配置、立体回転、FPS/TPSによる簡易動線・姿勢確認、抽象家具の収納検討、価格比較、端末内保存に対応しています。クラウド同期は開発途中であり、AI画像解析、外部商品探索、Life Canvas連携はこのデモの対象外です。施工可否・通行可否・耐荷重・バリアフリー適合を保証するものではありません。</p>
      <a className="button" href={demo}>操作デモを開く →</a>
    </section>
    <Link href="/#works">← 制作実績へ</Link>
  </main>;
}

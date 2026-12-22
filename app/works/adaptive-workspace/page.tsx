import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Adaptive Workspace | Portfolio',
  description: '業務目的に応じて、登録済みの機能・入出力から作業画面を組み立てる汎用業務UIフレームワーク。',
};

const demo = '/demos/adaptive-workspace/index.html?v=aw2';
const screens = '/images/adaptive-workspace/';

export default function AdaptiveWorkspacePage(){
  return <main>
    <section className="hero">
      <p className="eyebrow">CASE STUDY / 操作デモ公開・本体PoC</p>
      <h1>Adaptive Workspace<span>業務に合わせて、UIを構成する。</span></h1>
      <p>業務処理と画面を分離し、登録済み機能の型・意味・権限を使って、業務目的に合うワークスペースを構成する汎用フレームワークです。既存の業務APIや新規機能を組み合わせる設計を検証しています。</p>
      <div className="detail-demo">
        <a className="feature-primary" href={demo}>UI構成デモを始める</a>
        <p>ログイン不要。「目的を選ぶ → 画面を作る → 操作を試す」の3ステップで、勤怠・休暇または受注・在庫の架空シナリオを体験できます。現在の提案はルールベースで、生成AIや本番システムへの接続はありません。</p>
        <figure style={{margin:0}}>
          <img src={screens+'demo-studio.png?v=aw2'} width={1440} height={1000} alt="受注から在庫を確認する目的を選び、登録済みの機能と接続で画面構成をプレビュー"/>
          <figcaption>画面提案 — 選んだ目的に必要な機能と、そのデータ接続をプレビューで確認。</figcaption>
        </figure>
      </div>
      <div className="screen-grid" aria-label="業務画面とスマートフォン対応">
        <figure>
          <img src={screens+'demo-runtime.png?v=aw2'} width={1440} height={1000} style={{width:'100%',height:'auto'}} alt="受注の商品コードを在庫照会に採用し、架空の在庫数を確認"/>
          <figcaption>業務を体験 — 案内に沿ってデータを連携し、照会結果を確認。</figcaption>
        </figure>
        <figure style={{maxWidth:260,marginInline:'auto'}}>
          <img src={screens+'demo-mobile.png?v=aw2'} width={390} height={844} style={{width:'100%',height:'auto'}} alt="スマートフォン相当の画面で二つの業務目的から選択"/>
          <figcaption>スマートフォン — 目的選択から迷わず開始できる3ステップ。</figcaption>
        </figure>
      </div>
    </section>
    <section>
      <h2>開発背景</h2>
      <p>業務システムでは、似た一覧やフォームを用途ごとに実装することで改修や連携の負担が増えます。業務処理・機能定義・画面構成を分け、同じ汎用UIで新しい業務機能を扱える構造を目指しました。</p>
      <h2>体験できること</h2>
      <ol>
        <li>「勤怠から休暇を申請」または「受注から在庫を確認」を選ぶ。</li>
        <li>自動で組み上げた画面案とデータのつながりを確認し、採用・保存する。</li>
        <li>次の操作の案内に沿って日付や商品コードを受け渡し、架空の照会・申請を体験する。</li>
      </ol>
      <p>権限の切り替えは目的選択画面から、機能配置・データ接続・構成JSONは画面作成時の詳細設定から確認できます。</p>
      <a className="button" href={demo}>UI構成デモを始める →</a>
    </section>
    <section>
      <h2>設計上の判断</h2>
      <h3>業務コード・定義・汎用描画を分離</h3>
      <p>既存の業務機能と新しい機能を共通の契約で登録し、一覧・フォームを共通のレンダラーから構成します。入出力は型と意味の一致、承認された変換・接続を通じて扱います。</p>
      <h3>AIによる提案と業務実行を分離</h3>
      <p>将来は生成AIが目的を解釈し、許可された部品からUI構成を提案する構想です。AIに任意コードの作成・実行や業務更新を任せるのではなく、利用者が採用し、サーバーが認可と入力検証を担う方針です。</p>
      <h3>必須対応と利用者の選好を分離</h3>
      <p>製品本体では、表示頻度の設定や個別の配置を変更しても、業務上必要な対応を別の枠として保持する構成を試作しています。</p>
      <div className="architecture" aria-label="Adaptive Workspaceの構成">
        <div>業務機能・API / 機能定義（型・意味・権限）</div>
        <p aria-hidden="true">↓</p>
        <div className="architecture-row"><span>目的別の構成提案</span><span>サーバー側の検証・構成エンジン</span></div>
        <p aria-hidden="true">↓ 利用者による構成の採用・保存 ↓</p>
        <div>共通レンダラー / 一覧・フォーム・入力候補</div>
      </div>
      <h2>実装・検証と今後の構想</h2>
      <h3>製品本体（非公開PoC）</h3>
      <p>Node.js・SQLiteのローカルPoCで、人事・総務と受注・在庫の機能登録、認可、既存API相当の接続、状態変化、表示設定、構成エディタを実装。目的別提案を含む単体・API 23/23、新しいエディタのブラウザー操作15/15と既存の2シナリオを検証済みです。実運用サービスではありません。</p>
      <h3>独立した公開デモ</h3>
      <p>HTML・CSS・JavaScriptのみで、4つの機能と2種類の業務目的を再現した短縮版です。ロール切り替えは模擬的なもので、認証・サーバー認可・DB・実AIはありません。入力・保存・模擬申請はブラウザーのメモリー内で完結し、ページの再読み込みで消えます。3ステップのUI改修版では、モデルテスト14/14、PC・スマートフォン相当（390px・320px）のブラウザー操作22/22に合格しています。実機全般の動作や、実運用時の安全性を保証するものではありません。</p>
      <h3>今後の構想</h3>
      <p>実AIによる自然言語からの構成提案、異なる業務領域の機能を横断する接続、導入・運用時の権限制御や監査、利用者による操作効率の評価を検討しています。これらは現在の公開デモには含まれません。</p>
      <h3>設計とAI活用</h3>
      <p>業務コードとUI定義の分離、型・意味による接続、提案と業務実行の分離という開発者の設計方針を起点に、AIによる実装支援で目的別の画面構成、公開用の短縮デモ、検証手順を構築しました。</p>
      <a className="feature-primary" href={demo}>UI構成デモを始める</a>
    </section>
    <Link href="/#works">← 個人開発プロダクトへ</Link>
  </main>;
}

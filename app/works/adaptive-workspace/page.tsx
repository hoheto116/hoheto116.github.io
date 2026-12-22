import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Adaptive Workspace | Portfolio',
  description: '利用者の指示・業務状態・フローに応じて、登録済みコンポーネントから作業画面を動的に構成する汎用業務UIフレームワーク。',
};

const demo = '/demos/adaptive-workspace/index.html?v=aw3';
const screens = '/images/adaptive-workspace/';

export default function AdaptiveWorkspacePage(){
  return <main>
    <section className="hero">
      <p className="eyebrow">CASE STUDY / 操作デモ公開・本体PoC</p>
      <h1>Adaptive Workspace<span>業務に応じて、画面が組み変わる。</span></h1>
      <p>開発者が再利用可能な業務コンポーネントを登録し、利用者の指示・業務状態・フローに応じてワークスペースを動的に構成する汎用フレームワークです。完成画面を業務ごとに固定せず、機能の型・意味・権限と接続を使って画面を組み立てます。</p>
      <div className="detail-demo">
        <a className="feature-primary" href={demo}>UI構成デモを始める</a>
        <p>ログイン不要。指示に合わせて画面を構成し、部品登録や模擬申請の受信によって画面が組み変わる様子を体験できます。指示は登録語彙によるルールベースの照合で、生成AIや本番システムには接続しません。</p>
        <figure style={{margin:0}}>
          <img src={screens+'demo-studio.png?v=aw3'} width={1440} height={1000} alt="休暇を取りたいという指示に応じて勤怠一覧と有給休暇申請を構成した画面"/>
          <figcaption>指示による構成 — 勤怠一覧と休暇申請が組み合わされ、構成の理由を確認できる。</figcaption>
        </figure>
      </div>
      <div className="screen-grid" aria-label="業務画面とスマートフォン対応">
        <figure>
          <img src={screens+'demo-runtime.png?v=aw3'} width={1440} height={1000} style={{width:'100%',height:'auto'}} alt="受注と在庫の作業面に模擬申請の受信によって承認待ちの必須対応が追加された画面"/>
          <figcaption>状態による再構成 — 同じ指示のまま、承認が必要になると必須対応の部品が加わる。</figcaption>
        </figure>
        <figure style={{maxWidth:260,marginInline:'auto'}}>
          <img src={screens+'demo-mobile.png?v=aw3'} width={390} height={844} style={{width:'100%',height:'auto'}} alt="スマートフォン相当の画面で指示の入力、役割の切り替え、模擬イベント受信を操作"/>
          <figcaption>スマートフォン相当 — 指示の入力から構成・業務操作を試せる。</figcaption>
        </figure>
      </div>
    </section>
    <section>
      <h2>開発背景</h2>
      <p>業務システムでは、似た一覧やフォームを用途ごとに実装することで改修や連携の負担が増えます。業務処理・機能定義・画面構成を分け、同じ汎用UIで新しい業務機能を扱える構造を目指しました。</p>
      <h2>体験できること</h2>
      <ol>
        <li>「休みを取りたい」などの指示を入力して、登録済みの機能から画面を構成する。</li>
        <li>「部品登録を試す」から勤怠例外一覧を追加し、既存の接続に基づく構成の変化を確認する。</li>
        <li>承認担当に切り替え、受注・在庫の作業面で「休暇申請が届く」を押し、指示を変えずに必須対応が加わることを確認する。</li>
        <li>架空の申請を承認し、残件数に応じて次の部品へ遷移する流れを体験する。</li>
      </ol>
      <p>右側（狭い画面では作業面の下）の構成理由・登録コンポーネント・遷移の記録から、部品が表示された理由と状態変化を確認できます。候補の反映と業務の実行は利用者が明示的に行います。</p>
      <a className="button" href={demo}>UI構成デモを始める →</a>
    </section>
    <section>
      <h2>設計上の判断</h2>
      <h3>業務コード・定義・汎用描画を分離</h3>
      <p>既存の業務機能と新しい機能を共通の契約で登録し、一覧・フォームを共通のレンダラーから構成します。入出力は型と意味の一致、承認された変換・接続を通じて扱います。</p>
      <h3>AIによる提案と業務実行を分離</h3>
      <p>将来は生成AIが目的を解釈し、許可された部品からUI構成を提案する構想です。AIに任意コードの作成・実行や業務更新を任せるのではなく、利用者が採用し、サーバーが認可と入力検証を担う方針です。</p>
      <h3>必須対応と利用者の選好を分離</h3>
      <p>業務上必要な対応と利用者の選好を分け、業務状態から必須の部品を構成する考え方です。独立デモでは模擬申請の到着・承認後の残件数・入力中の再構成保留を再現しています。</p>
      <div className="architecture" aria-label="Adaptive Workspaceの構成">
        <div>業務機能・API / 機能定義（型・意味・権限）</div>
        <p aria-hidden="true">↓</p>
        <div className="architecture-row"><span>指示・業務フロー・業務状態</span><span>型と意味・権限による構成エンジン</span></div>
        <p aria-hidden="true">↓ 構成・再構成 / 明示的な業務実行 ↓</p>
        <div>共通レンダラー / 一覧・フォーム・入力候補</div>
      </div>
      <h2>実装・検証と今後の構想</h2>
      <h3>製品本体（非公開PoC）</h3>
      <p>Node.js・SQLiteのローカルPoCで、人事・総務と受注・在庫の機能登録、認可、既存API相当の接続、状態変化、表示設定、構成エディタを実装。目的別提案を含む単体・API 23/23、新しいエディタのブラウザー操作15/15と既存の2シナリオを検証済みです。実運用サービスではありません。</p>
      <h3>独立した公開デモ</h3>
      <p>HTML・CSS・JavaScriptで独立実装したコンセプトデモです。7つの登録部品と後付け登録例1つを、業務別の完成画面テンプレートなしで構成します。ロール・業務状態・申請は模擬的なもので、認証・サーバー認可・DB・実AIはありません。架空データだけをブラウザーのメモリー内で扱い、再読み込みでリセットします。公開候補版はモデルテスト18/18、PC・スマートフォン相当（390px・320px）のブラウザー操作18/18、本体の回帰テスト23/23に合格しています。独立デモの追加再現を本体の実装済み機能とは区別しており、実機全般の動作や実運用時の安全性を保証するものではありません。</p>
      <h3>今後の構想</h3>
      <p>実AIによる自然言語からの構成提案、異なる業務領域の機能を横断する接続、導入・運用時の権限制御や監査、利用者による操作効率の評価を検討しています。これらは現在の公開デモには含まれません。</p>
      <h3>設計とAI活用</h3>
      <p>業務コードとUI定義の分離、型・意味による接続、提案と業務実行の分離という開発者の設計方針を起点に、AIによる実装支援で状態・指示に応じたコンポーネント構成の独立デモと検証手順を構築しました。</p>
      <a className="feature-primary" href={demo}>UI構成デモを始める</a>
    </section>
    <Link href="/#works">← 個人開発プロダクトへ</Link>
  </main>;
}

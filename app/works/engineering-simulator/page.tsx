import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Engineering Simulator | Portfolio',
  description: '仮想企業で、要件ヒアリング・計画・レビュー・納品を体験する学習プロダクト。',
};

const demo = '/demos/engineering-simulator/index.html?v=es2';
const screens = '/images/engineering-simulator/';

export default function EngineeringSimulatorPage() {
  return <main>
    <section className="hero">
      <p className="eyebrow">CASE STUDY / 体験デモ公開・本体開発中</p>
      <h1>Engineering Simulator<span>コードを書く、その前と後にも実務がある。</span></h1>
      <p>曖昧な業務依頼を受け、関係者と要件を確認し、計画・検証・レビュー・納品まで進める。仮想企業の新人エンジニアとして、課題解決の一連の流れを練習する学習プロダクトです。</p>
      <div className="detail-demo">
        <a className="feature-primary" href={demo}>業務体験デモを始める</a>
        <p>ログイン不要。架空の店舗売上集計を題材にした短縮デモです。選択式の固定応答で相談・レビュー・納品を体験できます。返信の入力中表示、先輩からの助言、システム通知で業務の進行を案内します。実AI・コード実行・ファイル送信・正式採点はありません。操作記録は再読み込みで消えます。</p>
        <figure style={{margin:0}}>
          <img src={screens+'demo-chat.png?v=es2'} width={1440} height={1000} alt="業務担当者とのチャット、架空の売上明細と開始合意の確認画面"/>
          <figcaption>PCの体験デモ — 相談相手、会話、業務資料・合意を同じワークスペースに表示。</figcaption>
        </figure>
      </div>
      <div className="screen-grid" aria-label="PCとスマートフォンでのデモ画面">
        <figure>
          <img src={screens+'demo-tasks.png?v=es2'} width={1440} height={1000} style={{width:'100%',height:'auto'}} alt="4段階に分けた8件のタスクと手動進捗を表示するデモ"/>
          <figcaption>タスク管理 — 進捗は自分で更新し、業務完了とは分けて管理。</figcaption>
        </figure>
        <figure style={{maxWidth:240,marginInline:'auto'}}>
          <img src={screens+'demo-mobile.png?v=es2'} width={390} height={844} style={{width:'100%',height:'auto'}} alt="スマートフォン相当のタスク画面に先輩エンジニアからのメッセージが届くデモ"/>
          <figcaption>スマートフォン — 作業中も先輩からの助言やシステム通知が届く。</figcaption>
        </figure>
      </div>
    </section>
    <section>
      <h2>開発背景</h2>
      <p>プログラミング演習では仕様が明確なことが多い一方、実際の仕事には、依頼の背景を確認し、関係者と認識を合わせ、品質と判断の根拠を説明する力が必要です。コードの正誤だけでは測れない、工程全体の経験を学習に取り入れることを目指しています。</p>
      <h2>デモで体験できること</h2>
      <ol>
        <li>経理担当・上司・先輩エンジニアと相談し、依頼内容、業務資料、納期を確認する。</li>
        <li>開始案の試用承認を確認し、開始を確定してタスクを管理する。必要に応じて納期変更を申請する。</li>
        <li>架空の集計結果を成果物として提出し、レビューで検証の考え方を説明する。</li>
        <li>指摘に応じて新版を提出し、承認・受入・完了の確定と振り返りを行う。</li>
      </ol>
      <a className="button" href={demo}>業務体験デモを始める →</a>
    </section>
    <section>
      <h2>設計上の判断</h2>
      <h3>AIを使うことと、判断を任せることを分ける</h3>
      <p>学習者が外部AIを使うことを許容する構想です。一方、設計意図、検証方法、レビューを受けて改善した理由は、自ら説明できることを重視します。</p>
      <h3>進捗と完了を独立させる</h3>
      <p>タスクの進捗は学習者が手動で更新し、業務完了は成果物のレビュー・受入と明示的な確定に基づきます。納期交渉や手戻りも学びの過程と捉えます。</p>
      <h3>提出版と承認の対応を残す</h3>
      <p>レビュー対象の版を固定し、差し戻しから再提出した場合は新しい版への承認を要求します。承認履歴と成果物の状態を混同しない設計です。</p>
      <div className="architecture" aria-label="業務体験の状態遷移">
        <div>業務相談・要件確認 → 開始合意</div>
        <p aria-hidden="true">↓</p>
        <div className="architecture-row"><span>手動タスク・納期調整</span><span>成果物の版管理・レビュー</span></div>
        <p aria-hidden="true">↓ 最新版の承認・受入 ↓</p>
        <div>完了確定 → 振り返り</div>
      </div>
      <h2>実装・検証と今後の構想</h2>
      <p>製品本体では、ローカル環境での相談・手動進捗、提出版の管理、試用レビュー、納期調整、受入・完了、試用評価の実装と検証を進めています。実運用サービスとしては未公開です。</p>
      <p>ブラウザー向けの独立デモでは、PCとスマートフォン相当（320・390px）の画面で返信待ち、通知、状態遷移・再提出・完了・リセットを検証済みです。実機全般での動作を保証するものではありません。</p>
      <p>将来的には、AIによる文脈に応じた応答、正式な評価方法、学習環境の認証・保管、費用管理、学習者による試行を検討します。これらは公開デモの機能ではありません。</p>
      <h3>技術構成</h3>
      <p>製品のローカル試用：Node.js / SQLite。公開デモ：HTML / CSS / JavaScript（独立した状態遷移モデル、外部サービス接続なし）。</p>
      <h3>設計とAI活用</h3>
      <p>手動進捗、外部AIの利用許容、納期交渉と業務完了・評価の区別は開発者の設計判断を起点としています。公開用の合成シナリオ・UI・検証はAIの実装支援を用いて構築しました。</p>
      <a className="feature-primary" href={demo}>業務体験デモを始める</a>
    </section>
    <Link href="/#works">← 制作実績へ</Link>
  </main>;
}

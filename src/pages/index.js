import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import HomepageFeatures, {PHASES} from '@site/src/components/HomepageFeatures';

import Heading from '@theme/Heading';
import styles from './index.module.css';

function HomepageHeader() {
  const {siteConfig} = useDocusaurusContext();
  const written = PHASES.filter((p) => p.ready).reduce((sum, p) => sum + p.count, 0);
  return (
    <header className={clsx('hero hero--primary', styles.heroBanner)}>
      <div className="container">
        <Heading as="h1" className="hero__title">
          {siteConfig.title}
        </Heading>
        <p className="hero__subtitle">
          Ôn lại nền tảng Backend Java theo lộ trình, hiểu tới bản chất, bám sát câu hỏi phỏng vấn.
        </p>
        <div className={styles.buttons}>
          <Link className="button button--secondary button--lg" to="/docs/java-core/lo-trinh">
            Bắt đầu với lộ trình Java Core
          </Link>
          <Link className="button button--outline button--secondary button--lg" to="/blog">
            Đọc bài chia sẻ
          </Link>
        </div>
        <p className={styles.stats}>
          {written} bài đã viết · {PHASES.length} giai đoạn · ví dụ chạy trên Java 21
        </p>
      </div>
    </header>
  );
}

export default function Home() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <Layout
      title="Trang chủ"
      description={`${siteConfig.title}: ${siteConfig.tagline}. Lộ trình ôn tập Java Core cho phỏng vấn Backend.`}>
      <HomepageHeader />
      <main>
        <HomepageFeatures />
      </main>
    </Layout>
  );
}

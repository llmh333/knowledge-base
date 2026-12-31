import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Heading from '@theme/Heading';
import styles from './styles.module.css';

// Viết xong một phần thì đổi ready thành true.
export const PHASES = [
  {title: 'Nền tảng ngôn ngữ', desc: 'JVM, kiểu dữ liệu, String, class và object', stars: 3, count: 12, ready: true, to: '/docs/java-core/nen-tang/jvm-jdk-jre'},
  {title: 'Bộ nhớ JVM', desc: 'Stack, heap, Garbage Collection, memory leak', stars: 3, count: 4, ready: true, to: '/docs/java-core/bo-nho-jvm/bo-cuc-bo-nho-jvm'},
  {title: 'OOP', desc: '4 tính chất, interface và abstract class', stars: 3, count: 5, ready: true, to: '/docs/java-core/oop/encapsulation'},
  {title: 'Exception', desc: 'try-catch-finally, checked và unchecked', stars: 3, count: 3, ready: true, to: '/docs/java-core/exception/try-catch-finally'},
  {title: 'Generics', desc: 'Generic class, wildcard, type erasure', stars: 2, count: 3, ready: true, to: '/docs/java-core/generics/generic-class-method'},
  {title: 'Collections', desc: 'List, Set, Map, HashMap bên trong', stars: 3, count: 7, ready: true, to: '/docs/java-core/collections/tong-quan'},
  {title: 'Lập trình hàm & Stream', desc: 'Lambda, functional interface, Stream API', stars: 3, count: 6, ready: true, to: '/docs/java-core/functional/nguyen-ly'},
  {title: 'Concurrency', desc: 'Thread, Memory Model, ExecutorService', stars: 3, count: 15, ready: true, to: '/docs/java-core/concurrency/thread-co-ban'},
  {title: 'IO & NIO', desc: 'Byte và char stream, buffer, NIO', stars: 1, count: 5, ready: true, to: '/docs/java-core/io-nio/io-tong-quan'},
  {title: 'Date & Time', desc: 'java.time, múi giờ', stars: 2, count: 3, ready: true, to: '/docs/java-core/date-time/legacy-vs-java-time'},
  {title: 'Reflection', desc: 'Reflection, dynamic proxy', stars: 2, count: 3, ready: true, to: '/docs/java-core/reflection/reflection-co-ban'},
  {title: 'JDBC', desc: 'PreparedStatement, transaction', stars: 2, count: 3, ready: true, to: '/docs/java-core/jdbc/jdbc-co-ban'},
  {title: 'Regex, Logging, JSON', desc: 'Công cụ dùng hằng ngày', stars: 1, count: 3, ready: true, to: '/docs/java-core/khac/regex'},
];

const PRINCIPLES = [
  {
    icon: '🎯',
    title: 'Bắt đầu từ câu hỏi phỏng vấn',
    text: 'Mỗi bài mở đầu bằng những câu hay bị hỏi, rồi mới đi vào kiến thức để trả lời chúng.',
  },
  {
    icon: '🔍',
    title: 'Hiểu bản chất bên trong',
    text: 'Không dừng ở cách dùng API: HashMap chia bucket thế nào, vì sao cần volatile, thread pool nhận việc theo thứ tự nào.',
  },
  {
    icon: '▶️',
    title: 'Code chạy được, có tự kiểm tra',
    text: 'Ví dụ đều chạy được trên Java 21. Cuối bài có câu hỏi tự kiểm tra và bản tóm tắt 30 giây để ôn nhanh.',
  },
];

function Stars({n}) {
  return (
    <span className={styles.stars} title={`Mức độ hỏi phỏng vấn: ${n}/3`}>
      {'★'.repeat(n)}
      <span className={styles.starsOff}>{'★'.repeat(3 - n)}</span>
    </span>
  );
}

export default function HomepageFeatures() {
  return (
    <>
      <section className={styles.section}>
        <div className="container">
          <div className="row">
            {PRINCIPLES.map((p) => (
              <div key={p.title} className="col col--4 margin-bottom--md">
                <div className={styles.principle}>
                  <div className={styles.icon} aria-hidden="true">{p.icon}</div>
                  <Heading as="h3">{p.title}</Heading>
                  <p>{p.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={clsx(styles.section, styles.roadmap)}>
        <div className="container">
          <Heading as="h2" className="text--center">Lộ trình Java Core</Heading>
          <p className="text--center margin-bottom--lg">
            13 phần, học theo thứ tự từ trên xuống. Số sao là mức độ hay bị hỏi khi phỏng vấn.
          </p>
          <div className={styles.grid}>
            {PHASES.map((p, i) => (
              <Link key={p.title} to={p.to} className={clsx(styles.card, !p.ready && styles.cardPending)}>
                <div className={styles.cardTop}>
                  <span className={styles.phaseNo}>Phần {i + 1}</span>
                  <Stars n={p.stars} />
                </div>
                <Heading as="h3" className={styles.cardTitle}>{p.title}</Heading>
                <p className={styles.cardDesc}>{p.desc}</p>
                <span className={styles.cardMeta}>
                  {p.count} bài{!p.ready && <span className={styles.badge}>Đang soạn</span>}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

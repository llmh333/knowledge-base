---
title: "Logging"
description: Vì sao không dùng System.out, SLF4J và Logback, các mức log, phân cấp logger, log có tham số, ghi log exception, MDC để lần theo request, những gì không được ghi vào log.
tags: [tools, logging, spring, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Tại sao không dùng `System.out.println` để log?
- SLF4J, Logback, Log4j2 khác nhau thế nào?
- Có những mức log nào? Khi nào dùng mức nào?
- Làm sao lần theo log của **một request** giữa hàng nghìn request chạy đồng thời?

## Bản chất: log là dữ liệu vận hành

Khi ứng dụng chạy trên server, log là thứ duy nhất cho bạn biết chuyện gì đã xảy ra. `System.out.println` không đủ: không có mức độ quan trọng, không bật tắt theo package được, không có thời gian, tên thread, không ghi ra file hay đẩy lên hệ thống tập trung (ELK, Loki, CloudWatch), và ghi đồng bộ có khóa nên chậm khi tải cao.

### Facade và implementation

| Lớp | Thư viện | Vai trò |
|---|---|---|
| **Facade (API)** | **SLF4J** | Code của bạn chỉ gọi `org.slf4j.Logger`. Không phụ thuộc thư viện ghi log cụ thể |
| **Implementation** | **Logback** (mặc định của Spring Boot), Log4j2 | Thực sự định dạng và ghi log ra console, file, mạng |
| Có sẵn trong JDK | `java.util.logging` (JUL) | Ít dùng trong ứng dụng Spring, nhưng một số thư viện dùng. Spring Boot chuyển hướng nó về SLF4J |

Nhờ facade, thư viện bạn dùng ghi log qua SLF4J, và ứng dụng chọn Logback hay Log4j2 chỉ bằng dependency. Đây là cùng ý tưởng với JDBC: code viết theo interface, driver cài đặt (xem bài [JDBC cơ bản](../11-jdbc/01-jdbc-co-ban.md)).

## Mức log

| Mức | Dùng khi | Ví dụ |
|---|---|---|
| `ERROR` | Lỗi cần người can thiệp, một thao tác thất bại | Không kết nối được cổng thanh toán |
| `WARN` | Bất thường nhưng hệ thống vẫn chạy được | Gọi lại API lần 2, cấu hình dùng giá trị mặc định |
| `INFO` | Sự kiện nghiệp vụ quan trọng, mốc vòng đời ứng dụng | Đơn hàng được tạo, ứng dụng khởi động xong |
| `DEBUG` | Chi tiết để debug, thường tắt trên production | Tham số đầu vào, câu SQL |
| `TRACE` | Chi tiết hơn nữa | Từng bước trong vòng lặp |

Logger được cấu hình ở mức nào thì **ghi mức đó và các mức cao hơn**. Ở mức `INFO`, các lệnh `debug()` và `trace()` bị bỏ qua.

### Phân cấp logger

Tên logger thường là tên class đầy đủ, và các tên **tạo thành cây theo dấu chấm**: `com.shop` là cha của `com.shop.order.OrderService`. Logger không được cấu hình mức riêng sẽ **thừa hưởng mức của logger cha gần nhất**, trên cùng là logger `ROOT`. Nhờ vậy có thể bật `DEBUG` cho đúng một package đang cần điều tra:

```yaml
# application.yml của Spring Boot
logging:
  level:
    root: INFO
    com.shop.order: DEBUG              # chỉ package order
    org.hibernate.SQL: DEBUG           # in câu SQL Hibernate sinh ra
```

## Ví dụ

Demo dùng SLF4J và Logback. Cần thêm ba JAR vào classpath: `slf4j-api`, `logback-classic`, `logback-core` (Spring Boot đã có sẵn qua `spring-boot-starter-logging`).

```java title="LoggingDemo.java"
import ch.qos.logback.classic.Level;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;

public class LoggingDemo {
    // Mỗi class một logger, static final, đặt tên theo class
    private static final Logger log = LoggerFactory.getLogger(LoggingDemo.class);
    private static final Logger orderLog = LoggerFactory.getLogger("com.shop.order.OrderService");
    private static final Logger paymentLog = LoggerFactory.getLogger("com.shop.payment.PaymentService");

    static int expensiveCalls = 0;
    static String expensiveDump() { expensiveCalls++; return "<dữ liệu rất lớn>"; }

    static void placeOrder(String requestId, String user, long amount) {
        MDC.put("requestId", requestId);               // gắn vào thread hiện tại, mọi dòng log sau đều mang theo
        try {
            orderLog.info("Tạo đơn cho user={} amount={}", user, amount);   // {} chỉ được ghép khi log thật sự được ghi
            orderLog.debug("Chi tiết giỏ hàng: {}", "3 sản phẩm");
            paymentLog.debug("Gọi cổng thanh toán");        // bị bỏ qua: package payment đang ở mức INFO
            if (amount > 1_000_000) throw new IllegalStateException("vượt hạn mức");
        } catch (IllegalStateException e) {
            orderLog.error("Tạo đơn thất bại cho user={}", user, e);         // exception để CUỐI, không có {} → in stack trace
        } finally {
            MDC.remove("requestId");                       // thread được dùng lại trong pool: phải xóa
        }
    }

    public static void main(String[] args) {
        // Cấu hình bằng code cho gọn. Thực tế dùng application.yml hoặc logback-spring.xml
        ((ch.qos.logback.classic.Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME)).setLevel(Level.INFO);
        ((ch.qos.logback.classic.Logger) LoggerFactory.getLogger("com.shop.order")).setLevel(Level.DEBUG);

        System.out.println("orderLog bật DEBUG? " + orderLog.isDebugEnabled() + " (thừa hưởng từ com.shop.order)");
        System.out.println("paymentLog bật DEBUG? " + paymentLog.isDebugEnabled() + " (thừa hưởng từ ROOT)");

        placeOrder("req-001", "an", 500_000);
        placeOrder("req-002", "binh", 2_000_000);

        // Tham số vẫn được TÍNH dù log bị bỏ qua: tránh gọi hàm tốn kém
        log.debug("dump: {}", expensiveDump());                           // expensiveDump() vẫn chạy!
        log.atDebug().addArgument(LoggingDemo::expensiveDump).log("dump: {}");   // SLF4J 2: chỉ tính khi cần
        System.out.println("expensiveDump được gọi " + expensiveCalls + " lần");
    }
}
```

Trong log thật, MDC được in ra bằng `%X{requestId}` trong pattern, ví dụ `logging.pattern.console` của Spring Boot. Demo này dùng định dạng mặc định của Logback nên không in MDC.

## MDC: lần theo một request

Hàng nghìn request chạy song song, log của chúng xen lẫn nhau. **MDC** (Mapped Diagnostic Context) là một `Map` gắn với **thread hiện tại** (bên dưới là `ThreadLocal`, xem bài [ThreadLocal](../07-concurrency/05-threadlocal.md)). Đặt `requestId` vào MDC ở đầu request (trong một `Filter`), mọi dòng log trong request đó đều mang `requestId`, và bạn lọc được toàn bộ log của một request.

- Phải **xóa MDC** khi request kết thúc, vì thread của Tomcat được dùng lại cho request khác.
- MDC **không tự đi theo** sang thread khác (`@Async`, `CompletableFuture`, thread pool). Phải tự sao chép, hoặc dùng `TaskDecorator`.
- Trong hệ thống nhiều service, **Micrometer Tracing** (trước đây là Spring Cloud Sleuth) tự đưa `traceId`, `spanId` vào MDC và truyền qua HTTP header.

:::caution[Bẫy phỏng vấn]
- **Ghép chuỗi trong log**: `log.debug("user " + user)` luôn tạo chuỗi kể cả khi `DEBUG` đang tắt. Dùng `{}`. Nhưng `{}` chỉ trì hoãn việc **ghép chuỗi**, các **tham số vẫn được tính**: `log.debug("{}", expensive())` vẫn gọi `expensive()`. Dùng `if (log.isDebugEnabled())` hoặc API `atDebug()` của SLF4J 2.
- **Log exception sai cách**: `log.error("Lỗi: " + e.getMessage())` làm mất stack trace. Truyền chính `e` làm tham số **cuối cùng**: `log.error("Lỗi khi tạo đơn {}", orderId, e)`.
- **Log rồi ném lại** (`catch (e) { log.error(..., e); throw e; }`) ở nhiều tầng làm cùng một lỗi bị in nhiều lần. Chỉ log ở nơi thật sự xử lý lỗi, thường là `@ControllerAdvice`.
- **Không bao giờ ghi vào log**: mật khẩu, token, số thẻ, thông tin cá nhân nhạy cảm. Log thường được nhiều người xem và lưu lâu.
- **Log4Shell** (CVE-2021-44228, cuối 2021): Log4j2 bản cũ thực thi lookup `${jndi:ldap://...}` nằm trong **chính nội dung log**, nên chỉ cần ghi một header do kẻ tấn công gửi lên là bị chạy code từ xa. Bài học: luôn cập nhật thư viện log.
:::

## Tự kiểm tra

<details>
<summary>Logger com.shop.order.OrderService không được cấu hình. com.shop được đặt WARN, ROOT là INFO. Lệnh orderLog.info(...) có được ghi không?</summary>

Không. Logger thừa hưởng mức của tổ tiên gần nhất có cấu hình, ở đây là `com.shop` với mức `WARN`. `INFO` thấp hơn `WARN` nên bị bỏ qua.
</details>

<details>
<summary>Tại sao trong một ứng dụng Spring Boot, thư viện dùng java.util.logging hay Log4j API vẫn ra chung định dạng với log của bạn?</summary>

Spring Boot thêm các cầu nối (`jul-to-slf4j`, `log4j-to-slf4j`) để chuyển log từ các API đó về SLF4J, và cuối cùng do Logback ghi ra. Mọi log đi qua một cấu hình duy nhất.
</details>

## Tóm tắt 30 giây

> Không dùng `System.out` để log. Code gọi SLF4J (facade), còn Logback (mặc định của Spring Boot) hoặc Log4j2 thực sự ghi log. Các mức từ thấp tới cao là TRACE, DEBUG, INFO, WARN, ERROR, và logger chỉ ghi từ mức được cấu hình trở lên. Tên logger tạo thành cây theo dấu chấm, logger con thừa hưởng mức của cha. Dùng `{}` thay vì ghép chuỗi, truyền exception làm tham số cuối để có stack trace. MDC gắn `requestId` vào thread để lần theo một request, nhớ xóa sau khi xong. Không ghi mật khẩu, token vào log.

## Nguồn tham khảo

- [Jenkov: Java Logging: Overview](https://jenkov.com/tutorials/java-logging/overview.html)
- [Jenkov: Java Logging: Log Levels](https://jenkov.com/tutorials/java-logging/levels.html)
- [Jenkov: Java Logging: Logger Hierarchy](https://jenkov.com/tutorials/java-logging/logger-hierarchy.html)

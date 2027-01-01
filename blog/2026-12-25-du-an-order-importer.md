---
slug: du-an-order-importer
title: "Từng bước xây dựng Order Importer: áp dụng toàn bộ Java Core vào một dự án"
tags: [java, du-an]
---

Học xong từng bài Java Core rồi, nhưng ghép chúng lại thành một chương trình thật thì sao? Bài này đi từng bước xây dựng **Order Importer**: một chương trình đọc file đơn hàng JSON, kiểm tra dữ liệu, lưu vào database và xuất báo cáo doanh thu. Không dùng Spring, chỉ Java 21 và vài thư viện nhỏ, để thấy rõ mỗi phần kiến thức nằm ở đâu.

{/* truncate */}

## Bài toán

Mỗi ngày, hệ thống bán hàng xuất ra một file `orders-YYYY-MM-DD.json`. Chương trình cần:

1. Đọc tất cả file đơn hàng trong thư mục `data/`, **song song** từng file.
2. Kiểm tra từng đơn: email, số điện thoại, số lượng. Đơn sai thì bỏ qua và ghi lại lý do, không làm hỏng cả file.
3. Lưu đơn hợp lệ vào database. Mỗi đơn gồm thông tin đơn và các dòng sản phẩm, phải lưu **trọn vẹn hoặc không lưu gì**.
4. Xuất báo cáo: doanh thu theo ngày (theo giờ Việt Nam), top khách hàng, số đơn theo hình thức thanh toán.

```mermaid
flowchart LR
  F["data/orders-*.json"] --> R["OrderFileReader<br/>Jackson"]
  R --> V["Validator<br/>annotation + reflection"]
  V --> DB[("H2<br/>JDBC + transaction")]
  DB --> RP["ReportService<br/>Stream API"]
  RP --> O["report.json"]
  I["ImportService<br/>virtual thread mỗi file"] -.điều phối.-> R
```

### Kiến thức của từng phần được dùng ở đâu

| Phần | Áp dụng trong dự án |
|---|---|
| [Nền tảng](/docs/java-core/nen-tang/record) | `record` cho dữ liệu, `enum` có method riêng cho từng hằng số |
| [OOP](/docs/java-core/oop/polymorphism) | Đa hình qua `enum`, service phụ thuộc vào interface |
| [Exception](/docs/java-core/exception/best-practices) | Hệ thống exception unchecked, bọc lỗi kỹ thuật và giữ `cause` |
| [Generics](/docs/java-core/generics/generic-class-method) | `Repository<T, ID>`, method generic `requireValid` |
| [Collections](/docs/java-core/collections/map) | `EnumMap`, `TreeMap`, `List.copyOf`, `computeIfAbsent` |
| [Functional & Stream](/docs/java-core/functional/stream-api) | `groupingBy`, `reducing` với `BigDecimal`, `Comparator` |
| [Concurrency](/docs/java-core/concurrency/executor-service) | Virtual thread, `invokeAll`, `ConcurrentHashMap` |
| [IO & NIO](/docs/java-core/io-nio/path-files) | `Path`, `Files`, `DirectoryStream` với glob |
| [Date & Time](/docs/java-core/date-time/java-time-api) | `Instant` để lưu, `ZoneId` để báo cáo, `Clock` để test |
| [Reflection](/docs/java-core/reflection/reflection-co-ban) | Validator tự viết đọc annotation lúc chạy |
| [JDBC](/docs/java-core/jdbc/transaction-batch) | `PreparedStatement`, transaction, batch insert |
| [Regex, Logging, JSON](/docs/java-core/khac/json-jackson) | `Pattern`, SLF4J với MDC, Jackson |

## Bước 1: Tạo project

```text
order-importer/
├── pom.xml
├── data/                          ← file đơn hàng đầu vào
└── src/main/
    ├── resources/logback.xml
    └── java/com/example/orders/
        ├── App.java
        ├── domain/                ← Order, OrderItem, PaymentMethod
        ├── exception/             ← AppException và các lớp con
        ├── validation/            ← annotation và Validator
        ├── io/                    ← OrderFileReader
        ├── repository/            ← Repository, JdbcOrderRepository
        ├── service/               ← ImportService
        └── report/                ← ReportService
```

Package chia **theo vai trò**, mỗi package một trách nhiệm. Với dự án nhỏ như thế này, chia theo layer là đủ rõ ràng.

```xml title="pom.xml"
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>order-importer</artifactId>
  <version>1.0.0</version>

  <properties>
    <maven.compiler.release>21</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>

  <dependencies>
    <dependency>
      <groupId>com.fasterxml.jackson.core</groupId>
      <artifactId>jackson-databind</artifactId>
      <version>2.21.5</version>
    </dependency>
    <dependency>
      <groupId>com.fasterxml.jackson.datatype</groupId>
      <artifactId>jackson-datatype-jsr310</artifactId>
      <version>2.21.5</version>
    </dependency>
    <dependency>
      <groupId>com.h2database</groupId>
      <artifactId>h2</artifactId>
      <version>2.4.240</version>
    </dependency>
    <dependency>
      <groupId>ch.qos.logback</groupId>
      <artifactId>logback-classic</artifactId>
      <version>1.5.18</version>
    </dependency>
  </dependencies>
</project>
```

Bốn thư viện: Jackson đọc và ghi JSON (thêm module `jsr310` cho `java.time`), H2 là database chạy trong bộ nhớ nên không cần cài đặt, Logback là phần ghi log phía sau SLF4J (`slf4j-api` được kéo theo tự động).

## Bước 2: Mô hình dữ liệu bằng record và enum

Đơn hàng chỉ chứa dữ liệu, không thay đổi sau khi tạo, nên dùng **record**. Tiền dùng **`BigDecimal`**, **không dùng `double`** vì số thực nhị phân không biểu diễn chính xác được số thập phân (`0.1 + 0.2` ra `0.30000000000000004`). Vài quy tắc khi dùng `BigDecimal`:

- **Tạo từ chuỗi hoặc số nguyên**: `new BigDecimal("0.02")`. Viết `new BigDecimal(0.02)` thì đã mang sẵn sai số của `double`.
- **So sánh bằng `compareTo`**, không dùng `equals`: `equals` so cả độ chia (scale), nên `2.0` và `2.00` là khác nhau.
- **Phép nhân và chia làm thay đổi scale**, nên phải làm tròn rõ ràng bằng `setScale(n, RoundingMode...)`. Riêng phép chia không chia hết mà không chỉ định cách làm tròn sẽ ném `ArithmeticException`.
- Tiền đồng Việt Nam không có đơn vị nhỏ hơn 1 đồng nên ta dùng scale 0. Với đô la (có cent) thì dùng scale 2.

Mỗi hình thức thanh toán có cách tính phí riêng. Thay vì viết `switch` ở nơi tính phí, mỗi hằng số enum tự cài đặt method `fee`: đây là **đa hình**. Thêm hình thức mới thì trình biên dịch bắt cài đặt luôn `fee`, không thể quên.

```java title="src/main/java/com/example/orders/domain/PaymentMethod.java"
package com.example.orders.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

public enum PaymentMethod {
    COD {               // thu hộ: 1%, tối thiểu 10.000đ
        @Override public BigDecimal fee(BigDecimal amount) {
            return percent(amount, "0.01").max(BigDecimal.valueOf(10_000));
        }
    },
    CARD {              // cổng thanh toán thẻ: 2%
        @Override public BigDecimal fee(BigDecimal amount) { return percent(amount, "0.02"); }
    },
    BANK_TRANSFER {     // chuyển khoản: miễn phí
        @Override public BigDecimal fee(BigDecimal amount) { return BigDecimal.ZERO; }
    };

    public abstract BigDecimal fee(BigDecimal amount);

    // Nhân theo tỷ lệ rồi làm tròn về đồng: luôn chỉ rõ cách làm tròn
    private static BigDecimal percent(BigDecimal amount, String rate) {
        return amount.multiply(new BigDecimal(rate)).setScale(0, RoundingMode.HALF_UP);
    }
}
```

```java title="src/main/java/com/example/orders/domain/OrderItem.java"
package com.example.orders.domain;

import com.example.orders.validation.Positive;
import com.example.orders.validation.Required;
import java.math.BigDecimal;

public record OrderItem(
        @Required String sku,
        @Positive int quantity,
        @Positive BigDecimal unitPrice) {

    public BigDecimal subtotal() { return unitPrice.multiply(BigDecimal.valueOf(quantity)); }
}
```

```java title="src/main/java/com/example/orders/domain/Order.java"
package com.example.orders.domain;

import com.example.orders.validation.Regex;
import com.example.orders.validation.Required;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record Order(
        @Required String id,
        @Required @Regex(value = "^[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+$", message = "email không hợp lệ")
        String customerEmail,
        @Regex(value = "^(0|\\+84)(3|5|7|8|9)\\d{8}$", message = "số điện thoại không hợp lệ")
        String customerPhone,                       // không bắt buộc, nhưng có thì phải đúng định dạng
        @Required Instant createdAt,
        @Required PaymentMethod payment,
        @Required List<OrderItem> items) {

    public Order {
        // Record chỉ immutable "nông": chép sang list bất biến để bên ngoài không sửa được
        items = items == null ? List.of() : List.copyOf(items);
    }

    public BigDecimal subtotal() {
        return items.stream().map(OrderItem::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal total() {
        BigDecimal subtotal = subtotal();
        return subtotal.add(payment.fee(subtotal));
    }

    public Order withItems(List<OrderItem> newItems) {      // object bất biến: "sửa" là tạo bản mới
        return new Order(id, customerEmail, customerPhone, createdAt, payment, newItems);
    }
}
```

Thời điểm đặt hàng dùng `Instant`, một thời điểm tuyệt đối không phụ thuộc múi giờ. Việc đổi sang giờ Việt Nam chỉ làm khi hiển thị và báo cáo.

## Bước 3: Hệ thống exception

Một exception gốc **unchecked** cho cả ứng dụng, và các lớp con cho từng loại lỗi. Unchecked vì phần lớn lỗi ở đây không thể xử lý tại chỗ, chỉ cần lan lên tới nơi quyết định (bỏ qua đơn, bỏ qua file).

```java title="src/main/java/com/example/orders/exception/AppException.java"
package com.example.orders.exception;

public class AppException extends RuntimeException {
    public AppException(String message) { super(message); }
    public AppException(String message, Throwable cause) { super(message, cause); }   // luôn giữ cause
}
```

```java title="src/main/java/com/example/orders/exception/ValidationException.java"
package com.example.orders.exception;

import java.util.List;

public class ValidationException extends AppException {
    private final List<String> errors;

    public ValidationException(List<String> errors) {
        super("Dữ liệu không hợp lệ: " + errors);
        this.errors = List.copyOf(errors);
    }

    public List<String> errors() { return errors; }
}
```

```java title="src/main/java/com/example/orders/exception/DataAccessException.java"
package com.example.orders.exception;

// Bọc SQLException (checked, chi tiết kỹ thuật) để tầng trên không phụ thuộc vào JDBC
public class DataAccessException extends AppException {
    public DataAccessException(String message, Throwable cause) { super(message, cause); }
}
```

## Bước 4: Validator bằng annotation và reflection

Ta tự làm một phiên bản thu nhỏ của Bean Validation. Ba annotation chỉ là **metadata**, phải có `RetentionPolicy.RUNTIME` thì lúc chạy mới đọc được. Annotation đặt trên thành phần của record với `@Target(FIELD)` sẽ được gắn vào field private tương ứng.

```java title="src/main/java/com/example/orders/validation/Required.java"
package com.example.orders.validation;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Không được null, chuỗi không được rỗng, collection không được rỗng. */
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
public @interface Required { }
```

```java title="src/main/java/com/example/orders/validation/Positive.java"
package com.example.orders.validation;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
public @interface Positive { }
```

```java title="src/main/java/com/example/orders/validation/Regex.java"
package com.example.orders.validation;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
public @interface Regex {
    String value();
    String message() default "sai định dạng";
}
```

Validator duyệt các field bằng reflection, đọc annotation và kiểm tra giá trị. Gặp một list chứa record (như `items`) thì kiểm tra lồng vào từng phần tử, nên lỗi có dạng `items[0].quantity`.

```java title="src/main/java/com/example/orders/validation/Validator.java"
package com.example.orders.validation;

import com.example.orders.exception.ValidationException;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

public final class Validator {
    // Mỗi regex chỉ biên dịch một lần. Nhiều thread cùng validate nên dùng ConcurrentHashMap
    private static final Map<String, Pattern> PATTERNS = new ConcurrentHashMap<>();

    private Validator() { }

    public static List<String> validate(Object obj) {
        List<String> errors = new ArrayList<>();
        validate(obj, "", errors);
        return errors;
    }

    /** Trả về chính object nếu hợp lệ, để viết gọn: repository.save(requireValid(order)). */
    public static <T> T requireValid(T obj) {
        List<String> errors = validate(obj);
        if (!errors.isEmpty()) throw new ValidationException(errors);
        return obj;
    }

    private static void validate(Object obj, String path, List<String> errors) {
        for (Field field : obj.getClass().getDeclaredFields()) {
            if (Modifier.isStatic(field.getModifiers())) continue;
            String name = path + field.getName();
            Object value = read(field, obj);

            if (field.isAnnotationPresent(Required.class) && isEmpty(value)) {
                errors.add(name + ": bắt buộc");
                continue;
            }
            Regex regex = field.getAnnotation(Regex.class);
            if (regex != null && value != null
                    && !PATTERNS.computeIfAbsent(regex.value(), Pattern::compile).matcher(value.toString()).matches()) {
                errors.add(name + ": " + regex.message());
            }
            if (field.isAnnotationPresent(Positive.class) && value instanceof Number n && !isPositive(n)) {
                errors.add(name + ": phải lớn hơn 0");
            }
            if (value instanceof List<?> list) {
                for (int i = 0; i < list.size(); i++) {
                    Object element = list.get(i);
                    if (element != null && element.getClass().isRecord()) {
                        validate(element, name + "[" + i + "].", errors);
                    }
                }
            }
        }
    }

    private static Object read(Field field, Object obj) {
        try {
            field.setAccessible(true);          // field của record là private
            return field.get(obj);
        } catch (IllegalAccessException e) {
            throw new IllegalStateException("Không đọc được field " + field.getName(), e);
        }
    }

    // Không dùng longValue(): 0.5 bị cắt thành 0 nên sẽ bị coi nhầm là không dương
    private static boolean isPositive(Number n) {
        return n instanceof BigDecimal b ? b.signum() > 0 : n.longValue() > 0;
    }

    private static boolean isEmpty(Object value) {
        return value == null
                || value instanceof String s && s.isBlank()
                || value instanceof Collection<?> c && c.isEmpty();
    }
}
```

Hai điểm đáng chú ý:
- `Pattern` thread-safe nên dùng chung được, còn `Matcher` thì không, nên mỗi lần kiểm tra tạo `Matcher` mới bằng `pattern.matcher(...)`.
- `computeIfAbsent` của `ConcurrentHashMap` là thao tác nguyên tử: hai thread cùng gặp một regex mới thì regex đó cũng chỉ được biên dịch một lần.

## Bước 5: Đọc file JSON

```java title="src/main/java/com/example/orders/io/OrderFileReader.java"
package com.example.orders.io;

import com.example.orders.domain.Order;
import com.example.orders.exception.AppException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.Reader;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class OrderFileReader {
    private final ObjectMapper mapper;        // thread-safe, tạo một lần và dùng chung

    public OrderFileReader(ObjectMapper mapper) { this.mapper = mapper; }

    public List<Path> listFiles(Path dir) {
        try (DirectoryStream<Path> stream = Files.newDirectoryStream(dir, "orders-*.json")) {
            List<Path> files = new ArrayList<>();
            stream.forEach(files::add);
            Collections.sort(files);          // Path là Comparable: sắp theo tên, tức theo ngày
            return files;
        } catch (IOException e) {
            throw new AppException("Không đọc được thư mục " + dir, e);
        }
    }

    public List<Order> read(Path file) {
        try (Reader reader = Files.newBufferedReader(file)) {     // mặc định UTF-8
            // Type erasure làm mất <Order> lúc chạy, TypeReference giữ lại thông tin kiểu đó
            return mapper.readValue(reader, new TypeReference<List<Order>>() { });
        } catch (IOException e) {             // kể cả JSON sai cú pháp (JsonProcessingException)
            throw new AppException("Không đọc được file " + file.getFileName(), e);
        }
    }
}
```

Dữ liệu mẫu cho ba ngày. Mỗi file cố ý có một vài trường hợp đặc biệt:

```json title="data/orders-2026-12-20.json"
[
  { "id": "DH001", "customerEmail": "an@example.com", "customerPhone": "0912345678",
    "createdAt": "2026-12-20T02:15:00Z", "payment": "COD",
    "items": [ { "sku": "BAN-PHIM", "quantity": 1, "unitPrice": 500000 },
               { "sku": "CHUOT", "quantity": 2, "unitPrice": 150000 } ] },
  { "id": "DH002", "customerEmail": "binh@example.com", "customerPhone": "+84387654321",
    "createdAt": "2026-12-20T09:30:00Z", "payment": "CARD",
    "items": [ { "sku": "MAN-HINH", "quantity": 1, "unitPrice": 3000000 } ] },
  { "id": "DH003", "customerEmail": "an@example.com", "note": "giao giờ hành chính",
    "createdAt": "2026-12-20T18:30:00Z", "payment": "BANK_TRANSFER",
    "items": [ { "sku": "TAI-NGHE", "quantity": 1, "unitPrice": 800000 } ] }
]
```

```json title="data/orders-2026-12-21.json"
[
  { "id": "DH004", "customerEmail": "chi@example.com", "customerPhone": "0987654321",
    "createdAt": "2026-12-21T04:00:00Z", "payment": "CARD",
    "items": [ { "sku": "SAC-DU-PHONG", "quantity": 2, "unitPrice": 400000 } ] },
  { "id": "DH005", "customerEmail": "khong-phai-email", "customerPhone": "12345",
    "createdAt": "2026-12-21T05:00:00Z", "payment": "COD",
    "items": [ { "sku": "CAP-SAC", "quantity": 0, "unitPrice": 50000 } ] }
]
```

```json title="data/orders-2026-12-22.json"
[
  { "id": "DH006", "customerEmail": "dung@example.com", "customerPhone": "0356789012",
    "createdAt": "2026-12-22T01:00:00Z", "payment": "COD",
    "items": [ { "sku": "GIAY-A4", "quantity": 500, "unitPrice": 60000 } ] },
  { "id": "DH007", "customerEmail": "binh@example.com", "customerPhone": "+84387654321",
    "createdAt": "2026-12-22T03:00:00Z", "payment": "BANK_TRANSFER",
    "items": [ { "sku": "LAPTOP", "quantity": 1, "unitPrice": 15000000 } ] }
]
```

- `DH003` có thêm trường `note` mà `Order` không có. Ta sẽ cấu hình Jackson bỏ qua trường lạ.
- `DH003` đặt lúc 18:30 UTC, tức **01:30 sáng 21/12** giờ Việt Nam: báo cáo phải tính vào ngày 21.
- `DH005` sai email, sai số điện thoại, số lượng bằng 0: validator phải bắt được cả ba lỗi.
- `DH006` có số lượng 500, vượt giới hạn 100 mà database quy định: dùng để kiểm tra transaction rollback.

## Bước 6: Repository với JDBC

Interface generic mô tả **cần làm gì**, không quan tâm lưu ở đâu:

```java title="src/main/java/com/example/orders/repository/Repository.java"
package com.example.orders.repository;

import java.util.List;
import java.util.Optional;

public interface Repository<T, ID> {
    void save(T entity);
    Optional<T> findById(ID id);    // không tìm thấy là chuyện bình thường: trả Optional, không ném exception
    List<T> findAll();
}
```

Cài đặt bằng JDBC. Một đơn gồm một dòng trong bảng `orders` và nhiều dòng trong `order_item`, nên phải lưu trong **một transaction**.

```java title="src/main/java/com/example/orders/repository/JdbcOrderRepository.java"
package com.example.orders.repository;

import com.example.orders.domain.Order;
import com.example.orders.domain.OrderItem;
import com.example.orders.domain.PaymentMethod;
import com.example.orders.exception.DataAccessException;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public class JdbcOrderRepository implements Repository<Order, String> {
    private static final String SELECT = """
            SELECT o.id, o.customer_email, o.customer_phone, o.created_at, o.payment,
                   i.sku, i.quantity, i.unit_price
            FROM orders o JOIN order_item i ON i.order_id = o.id
            """;

    private final String url;

    public JdbcOrderRepository(String url) { this.url = url; }

    private Connection connect() throws SQLException {
        return DriverManager.getConnection(url, "sa", "");   // ứng dụng thật: lấy từ connection pool (HikariCP)
    }

    public void createSchema() {
        try (Connection c = connect(); Statement st = c.createStatement()) {
            st.execute("""
                    CREATE TABLE IF NOT EXISTS orders (
                        id             VARCHAR(50) PRIMARY KEY,
                        customer_email VARCHAR(100) NOT NULL,
                        customer_phone VARCHAR(20),
                        created_at     TIMESTAMP WITH TIME ZONE NOT NULL,
                        payment        VARCHAR(20) NOT NULL
                    )""");
            st.execute("""
                    CREATE TABLE IF NOT EXISTS order_item (
                        order_id   VARCHAR(50) NOT NULL REFERENCES orders(id),
                        sku        VARCHAR(50) NOT NULL,
                        quantity   INT NOT NULL CHECK (quantity BETWEEN 1 AND 100),
                        unit_price DECIMAL(19, 0) NOT NULL
                    )""");
        } catch (SQLException e) {
            throw new DataAccessException("Không tạo được bảng", e);
        }
    }

    @Override
    public void save(Order order) {
        try (Connection c = connect()) {
            c.setAutoCommit(false);                                       // bắt đầu transaction
            try (PreparedStatement head = c.prepareStatement("INSERT INTO orders VALUES (?, ?, ?, ?, ?)");
                 PreparedStatement line = c.prepareStatement("INSERT INTO order_item VALUES (?, ?, ?, ?)")) {
                head.setString(1, order.id());
                head.setString(2, order.customerEmail());
                head.setString(3, order.customerPhone());
                head.setObject(4, order.createdAt().atOffset(ZoneOffset.UTC)); // JDBC 4.2 hỗ trợ java.time
                head.setString(5, order.payment().name());
                head.executeUpdate();

                for (OrderItem item : order.items()) {                     // nhiều dòng: gom thành batch
                    line.setString(1, order.id());
                    line.setString(2, item.sku());
                    line.setInt(3, item.quantity());
                    line.setBigDecimal(4, item.unitPrice());
                    line.addBatch();
                }
                line.executeBatch();
                c.commit();
            } catch (SQLException e) {
                c.rollback();                       // dòng trong bảng orders vừa thêm cũng bị hủy
                throw e;
            }
        } catch (SQLException e) {
            throw new DataAccessException("Không lưu được đơn " + order.id(), e);
        }
    }

    @Override
    public Optional<Order> findById(String id) {
        return query(SELECT + "WHERE o.id = ?", id).stream().findFirst();
    }

    @Override
    public List<Order> findAll() {
        return query(SELECT + "ORDER BY o.id", null);
    }

    // sql chỉ ghép từ hằng số trong code; giá trị từ bên ngoài luôn đi qua dấu ?
    private List<Order> query(String sql, String param) {
        Map<String, Order> orders = new LinkedHashMap<>();             // giữ đúng thứ tự trả về
        Map<String, List<OrderItem>> items = new HashMap<>();
        try (Connection c = connect(); PreparedStatement ps = c.prepareStatement(sql)) {
            if (param != null) ps.setString(1, param);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {                                     // JOIN: mỗi dòng sản phẩm là một dòng kết quả
                    String id = rs.getString("id");
                    if (!orders.containsKey(id)) {
                        orders.put(id, new Order(id,
                                rs.getString("customer_email"),
                                rs.getString("customer_phone"),
                                rs.getObject("created_at", OffsetDateTime.class).toInstant(),
                                PaymentMethod.valueOf(rs.getString("payment")),
                                List.of()));
                    }
                    items.computeIfAbsent(id, k -> new ArrayList<>())
                            .add(new OrderItem(rs.getString("sku"), rs.getInt("quantity"), rs.getBigDecimal("unit_price")));
                }
            }
        } catch (SQLException e) {
            throw new DataAccessException("Không truy vấn được đơn hàng", e);
        }
        return orders.values().stream().map(o -> o.withItems(items.get(o.id()))).toList();
    }
}
```

Giới hạn số lượng được đặt ở **database** (`CHECK`), validator không kiểm tra. Đơn `DH006` sẽ qua được validator, thêm được dòng vào bảng `orders`, rồi mới lỗi ở bước `executeBatch`. Khi đó `rollback()` hủy luôn dòng `orders` vừa thêm. Đó chính là tính nguyên tử (Atomicity) của transaction.

## Bước 7: Import song song từng file

```java title="src/main/java/com/example/orders/service/ImportService.java"
package com.example.orders.service;

import com.example.orders.domain.Order;
import com.example.orders.exception.AppException;
import com.example.orders.exception.DataAccessException;
import com.example.orders.exception.ValidationException;
import com.example.orders.io.OrderFileReader;
import com.example.orders.repository.Repository;
import com.example.orders.validation.Validator;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;

public class ImportService {
    private static final Logger log = LoggerFactory.getLogger(ImportService.class);

    public record FileResult(String file, int imported, List<String> rejected) { }

    private final OrderFileReader reader;
    private final Repository<Order, String> repository;    // phụ thuộc interface, không biết gì về JDBC

    public ImportService(OrderFileReader reader, Repository<Order, String> repository) {
        this.reader = reader;
        this.repository = repository;
    }

    public List<FileResult> importAll(List<Path> files) {
        List<Callable<FileResult>> tasks = files.stream()
                .<Callable<FileResult>>map(file -> () -> importFile(file))
                .toList();
        // Việc chủ yếu là chờ IO (đọc file, ghi database): mỗi file một virtual thread
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<FileResult> results = new ArrayList<>();
            for (Future<FileResult> future : executor.invokeAll(tasks)) {
                results.add(future.get());
            }
            return results;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();     // không nuốt yêu cầu dừng
            throw new AppException("Import bị dừng giữa chừng", e);
        } catch (ExecutionException e) {
            throw new AppException("Import lỗi ngoài dự kiến", e.getCause());
        }
    }

    private FileResult importFile(Path file) {
        String name = file.getFileName().toString();
        MDC.put("file", name);                      // mọi dòng log trong thread này đều mang tên file
        try {
            int imported = 0;
            List<String> rejected = new ArrayList<>();
            for (Order order : reader.read(file)) {
                try {
                    repository.save(Validator.requireValid(order));
                    imported++;
                } catch (ValidationException e) {   // lỗi dữ liệu: tình huống bình thường, WARN là đủ
                    log.warn("Bỏ qua đơn {}: {}", order.id(), e.errors());
                    rejected.add(order.id());
                } catch (DataAccessException e) {
                    log.error("Lưu đơn {} thất bại", order.id(), e);   // exception để cuối: in cả stack trace
                    rejected.add(order.id());
                }
            }
            log.info("Xong: {} đơn hợp lệ, {} đơn bị từ chối", imported, rejected.size());
            return new FileResult(name, imported, rejected);
        } catch (AppException e) {                  // lỗi cả file: không đọc được, JSON sai cú pháp
            log.error("Bỏ qua cả file", e);
            return new FileResult(name, 0, List.of("cả file"));
        } finally {
            MDC.remove("file");                     // MDC nằm trên ThreadLocal: luôn dọn sau khi xong
        }
    }
}
```

Điểm thiết kế quan trọng nhất: **mỗi task trả về kết quả riêng** (`FileResult`), thread chính gom lại sau khi tất cả xong. Không có biến đếm dùng chung giữa các thread, nên không có race condition, và cũng không cần `synchronized` hay `AtomicInteger`. Trạng thái dùng chung duy nhất là cache `PATTERNS` của validator, và nó đã là `ConcurrentHashMap`.

Lỗi được xử lý ở **đúng tầng có đủ thông tin để quyết định**: lỗi của một đơn thì bỏ qua đơn đó, lỗi đọc file thì bỏ qua cả file, và cả hai đều chỉ log **một lần**.

## Bước 8: Báo cáo bằng Stream API

```java title="src/main/java/com/example/orders/report/ReportService.java"
package com.example.orders.report;

import com.example.orders.domain.Order;
import com.example.orders.domain.PaymentMethod;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class ReportService {
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    public record CustomerRevenue(String email, BigDecimal revenue) { }

    public record Report(LocalDate generatedOn,
                         BigDecimal revenueLast7Days,
                         Map<LocalDate, BigDecimal> revenueByDay,
                         List<CustomerRevenue> topCustomers,
                         Map<PaymentMethod, Long> ordersByPayment) { }

    private final Clock clock;      // không gọi LocalDate.now() trực tiếp: test truyền Clock cố định vào

    public ReportService(Clock clock) { this.clock = clock; }

    public Report build(List<Order> orders) {
        LocalDate today = LocalDate.ofInstant(clock.instant(), VN);

        Map<LocalDate, BigDecimal> revenueByDay = orders.stream().collect(Collectors.groupingBy(
                o -> LocalDate.ofInstant(o.createdAt(), VN),     // ngày theo giờ Việt Nam, không phải UTC
                TreeMap::new,                                    // TreeMap: ngày tự sắp xếp tăng dần
                Collectors.reducing(BigDecimal.ZERO, Order::total, BigDecimal::add)));

        List<CustomerRevenue> topCustomers = orders.stream()
                .collect(Collectors.groupingBy(Order::customerEmail,
                        Collectors.reducing(BigDecimal.ZERO, Order::total, BigDecimal::add)))
                .entrySet().stream()
                .map(e -> new CustomerRevenue(e.getKey(), e.getValue()))
                .sorted(Comparator.comparing(CustomerRevenue::revenue).reversed())   // BigDecimal là Comparable
                .limit(3)
                .toList();

        Map<PaymentMethod, Long> ordersByPayment = orders.stream().collect(Collectors.groupingBy(
                Order::payment,
                () -> new EnumMap<>(PaymentMethod.class),        // key là enum: EnumMap gọn và nhanh nhất
                Collectors.counting()));

        Instant from = today.minusDays(6).atStartOfDay(VN).toInstant();
        BigDecimal revenueLast7Days = orders.stream()
                .filter(o -> !o.createdAt().isBefore(from))
                .map(Order::total)
                .reduce(BigDecimal.ZERO, BigDecimal::add);       // BigDecimal không có sum(): dùng reduce

        return new Report(today, revenueLast7Days, revenueByDay, topCustomers, ordersByPayment);
    }
}
```

Nếu nhóm theo `o.createdAt().atZone(ZoneOffset.UTC).toLocalDate()`, đơn `DH003` sẽ bị tính vào ngày 20 thay vì ngày 21. Lỗi kiểu này không làm chương trình dừng nên rất khó phát hiện: báo cáo cứ lệch âm thầm.

## Bước 9: Ghép lại và chạy

```xml title="src/main/resources/logback.xml"
<configuration>
  <appender name="CONSOLE" class="ch.qos.logback.core.ConsoleAppender">
    <encoder>
      <!-- %X{file}: lấy giá trị "file" trong MDC -->
      <pattern>%d{HH:mm:ss.SSS} %-5level [%X{file}] %logger{0} - %msg%n</pattern>
    </encoder>
  </appender>
  <root level="INFO">
    <appender-ref ref="CONSOLE"/>
  </root>
</configuration>
```

```java title="src/main/java/com/example/orders/App.java"
package com.example.orders;

import com.example.orders.io.OrderFileReader;
import com.example.orders.report.ReportService;
import com.example.orders.repository.JdbcOrderRepository;
import com.example.orders.service.ImportService;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class App {
    private static final Logger log = LoggerFactory.getLogger(App.class);

    public static void main(String[] args) throws Exception {
        Path dataDir = Path.of(args.length > 0 ? args[0] : "data");

        ObjectMapper mapper = new ObjectMapper()
                .registerModule(new JavaTimeModule())                      // Instant, LocalDate...
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)   // ghi ngày dạng "2026-12-20"
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES); // bỏ qua trường lạ như "note"

        // Tự nối các phần với nhau bằng constructor: đây là việc Spring làm thay ta (dependency injection)
        JdbcOrderRepository repository = new JdbcOrderRepository("jdbc:h2:mem:orders;DB_CLOSE_DELAY=-1");
        repository.createSchema();
        OrderFileReader reader = new OrderFileReader(mapper);
        ImportService importService = new ImportService(reader, repository);

        List<ImportService.FileResult> results = importService.importAll(reader.listFiles(dataDir));
        results.forEach(r -> log.info("{}: nhập {} đơn, từ chối {}", r.file(), r.imported(), r.rejected()));
        log.info("DH006 có trong database không? {}", repository.findById("DH006").isPresent());

        // Cố định "hôm nay" để kết quả lặp lại được. Chạy thật thì dùng Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"))
        Clock clock = Clock.fixed(Instant.parse("2026-12-22T10:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
        ReportService.Report report = new ReportService(clock).build(repository.findAll());

        Path out = Path.of("report.json");
        mapper.writerWithDefaultPrettyPrinter().writeValue(out.toFile(), report);
        log.info("Đã ghi báo cáo vào {}", out.toAbsolutePath());
        System.out.println(Files.readString(out));
    }
}
```

Chạy từ thư mục gốc của project (hoặc bấm Run trên `App` trong IDE):

```bash
mvn -q compile exec:java -Dexec.mainClass=com.example.orders.App
```

Kết quả (đã lược bớt stack trace; ba file chạy song song nên thứ tự các dòng log có thể khác mỗi lần):

```text
10:15:02.311 INFO  [orders-2026-12-20.json] ImportService - Xong: 3 đơn hợp lệ, 0 đơn bị từ chối
10:15:02.311 WARN  [orders-2026-12-21.json] ImportService - Bỏ qua đơn DH005: [customerEmail: email không hợp lệ, customerPhone: số điện thoại không hợp lệ, items[0].quantity: phải lớn hơn 0]
10:15:02.311 ERROR [orders-2026-12-22.json] ImportService - Lưu đơn DH006 thất bại
com.example.orders.exception.DataAccessException: Không lưu được đơn DH006
	at com.example.orders.repository.JdbcOrderRepository.save(JdbcOrderRepository.java:86)
	...
Caused by: org.h2.jdbc.JdbcBatchUpdateException: Check constraint violation: "CONSTRAINT_4B: "; SQL statement:
INSERT INTO order_item VALUES (?, ?, ?, ?) [23513-240]
	at org.h2.jdbc.JdbcPreparedStatement.executeBatch(JdbcPreparedStatement.java:1277)
	...
10:15:02.314 INFO  [orders-2026-12-21.json] ImportService - Xong: 1 đơn hợp lệ, 1 đơn bị từ chối
10:15:02.315 INFO  [orders-2026-12-22.json] ImportService - Xong: 1 đơn hợp lệ, 1 đơn bị từ chối
10:15:02.325 INFO  [] App - orders-2026-12-20.json: nhập 3 đơn, từ chối []
10:15:02.325 INFO  [] App - orders-2026-12-21.json: nhập 1 đơn, từ chối [DH005]
10:15:02.325 INFO  [] App - orders-2026-12-22.json: nhập 1 đơn, từ chối [DH006]
10:15:02.331 INFO  [] App - DH006 có trong database không? false
10:15:02.402 INFO  [] App - Đã ghi báo cáo vào /home/you/order-importer/report.json
{
  "generatedOn" : "2026-12-22",
  "revenueLast7Days" : 20486000,
  "revenueByDay" : {
    "2026-12-20" : 3870000,
    "2026-12-21" : 1616000,
    "2026-12-22" : 15000000
  },
  "topCustomers" : [ {
    "email" : "binh@example.com",
    "revenue" : 18060000
  }, {
    "email" : "an@example.com",
    "revenue" : 1610000
  }, {
    "email" : "chi@example.com",
    "revenue" : 816000
  } ],
  "ordersByPayment" : {
    "COD" : 1,
    "CARD" : 2,
    "BANK_TRANSFER" : 2
  }
}
```

Kiểm tra lại từng yêu cầu của bài toán:
- `DH005` bị từ chối với **cả ba** lỗi, các đơn khác trong cùng file vẫn được nhập.
- `DH006` lỗi ở database và **không còn trong database**: transaction đã rollback cả dòng trong bảng `orders`.
- Ngày 21 có doanh thu 1.616.000 = `DH003` (800.000, đặt lúc 01:30 sáng 21/12 giờ Việt Nam) + `DH004` (800.000 + 2% phí thẻ).
- `DH001` có tạm tính 800.000, phí COD 1% là 8.000 nhưng tối thiểu 10.000, nên tổng là 810.000.

## Từ dự án này tới Spring Boot

Phần lớn những gì ta tự viết đều có sẵn trong Spring, và giờ bạn biết chúng làm gì bên dưới:

| Tự viết trong bài | Spring Boot làm thay |
|---|---|
| `new` và truyền qua constructor trong `App` | Dependency injection, `@Service`, `@Repository` |
| `Validator` + annotation tự viết | Bean Validation: `@Valid`, `@NotBlank`, `@Pattern` |
| `setAutoCommit(false)`, `commit`, `rollback` | `@Transactional` (bằng proxy) |
| `JdbcOrderRepository` | `JdbcTemplate`, hoặc Spring Data JPA chỉ cần viết interface |
| `DriverManager.getConnection` | Connection pool HikariCP |
| Cấu hình `ObjectMapper`, `logback.xml` | Spring Boot cấu hình sẵn, chỉnh trong `application.yml` |

## Bài tập mở rộng

1. **Chống nhập trùng**: chạy chương trình hai lần trên cùng database thì lần hai bị lỗi khóa chính. Sửa để nhập lại một file là an toàn (idempotent), ví dụ bỏ qua đơn đã tồn tại.
2. **Giới hạn số file chạy cùng lúc**: nếu thư mục có 1.000 file, 1.000 virtual thread cùng mở kết nối database sẽ vượt giới hạn của database. Dùng `Semaphore` để chỉ cho tối đa 10 file ghi cùng lúc.
3. **Viết unit test** cho `ReportService` với `Clock` cố định, và cho `Validator` với từng loại lỗi.
4. **Xuất thêm báo cáo CSV** bằng `Files.newBufferedWriter`, chú ý encoding UTF-8 để Excel hiển thị đúng tiếng Việt.

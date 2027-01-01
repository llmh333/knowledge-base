---
title: "JDBC: Connection, Statement, ResultSet"
sidebar_label: JDBC cơ bản
description: Kiến trúc JDBC và driver, mở Connection, Statement với executeQuery và executeUpdate, duyệt ResultSet, bẫy wasNull, đóng tài nguyên, connection pool và HikariCP, JDBC nằm ở đâu so với JdbcTemplate và JPA.
tags: [jdbc, database]
---

## Câu hỏi tự hỏi

- JDBC là gì? Các thành phần chính?
- Tại sao cần connection pool?
- `executeQuery`, `executeUpdate`, `execute` khác nhau thế nào?
- JDBC, Spring `JdbcTemplate` và JPA/Hibernate liên quan với nhau thế nào?

## Bản chất: một chuẩn chung cho mọi database

**JDBC** (Java Database Connectivity) là bộ **interface** chuẩn trong package `java.sql`. Code của bạn chỉ làm việc với các interface này. Mỗi hãng database cung cấp một **driver** (file JAR) cài đặt các interface đó cho database của họ. Đổi từ MySQL sang PostgreSQL chủ yếu là đổi driver và chuỗi kết nối, còn code JDBC gần như giữ nguyên (tất nhiên, SQL riêng của từng database thì vẫn phải sửa).

```mermaid
flowchart LR
  A["Code của bạn"] --> B["JDBC API<br/>java.sql: Connection, Statement, ResultSet"]
  B --> C1["Driver MySQL"] --> D1[("MySQL")]
  B --> C2["Driver PostgreSQL"] --> D2[("PostgreSQL")]
  B --> C3["Driver H2"] --> D3[("H2")]
```

| Thành phần | Vai trò |
|---|---|
| `DriverManager` / `DataSource` | Tạo `Connection`. Code mới dùng `DataSource` (thường là connection pool) |
| `Connection` | Một phiên làm việc với database. Quản lý transaction |
| `Statement` / `PreparedStatement` | Gửi câu SQL tới database |
| `ResultSet` | Kết quả của câu `SELECT`, đọc từng dòng một |

Từ JDBC 4.0, driver **tự đăng ký** qua `ServiceLoader` khi có JAR trong classpath, nên không cần `Class.forName("...Driver")` nữa (xem bài [Class loading](../11-reflection/03-class-loading.md)).

## Chạy các demo trong phần này

Các demo dùng **H2**, một database viết bằng Java chạy ngay trong bộ nhớ, không cần cài đặt. Tải file `h2-2.x.jar` từ Maven Central (hoặc lấy trong `~/.m2/repository/com/h2database/h2/` nếu dự án của bạn đã dùng), rồi chạy:

```bash
java -cp h2-2.4.240.jar JdbcBasicsDemo.java
```

## Ví dụ: tạo bảng, ghi, đọc

```java title="JdbcBasicsDemo.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public class JdbcBasicsDemo {
    record Product(long id, String name, long price, Integer stock, LocalDate createdOn) {}

    public static void main(String[] args) throws SQLException {
        String url = "jdbc:h2:mem:shop";                    // database trong bộ nhớ, mất khi đóng kết nối cuối cùng
        try (Connection conn = DriverManager.getConnection(url, "sa", "");
             Statement st = conn.createStatement()) {

            System.out.println("kết nối tới: " + conn.getMetaData().getDatabaseProductName());

            // execute: DDL hoặc câu lệnh không biết trước loại
            st.execute("""
                    CREATE TABLE product (
                        id BIGINT AUTO_INCREMENT PRIMARY KEY,
                        name VARCHAR(100) NOT NULL,
                        price BIGINT NOT NULL,
                        stock INT,
                        created_on DATE DEFAULT CURRENT_DATE
                    )""");

            // executeUpdate: INSERT, UPDATE, DELETE → trả về số dòng bị ảnh hưởng
            int inserted = st.executeUpdate("""
                    INSERT INTO product (name, price, stock, created_on) VALUES
                    ('Bàn phím', 500000, 10, DATE '2026-12-01'),
                    ('Chuột', 200000, NULL, DATE '2026-12-10'),
                    ('Màn hình', 3000000, 0, DATE '2026-12-20')""");
            System.out.println("đã thêm " + inserted + " dòng");

            int updated = st.executeUpdate("UPDATE product SET price = price * 9 / 10 WHERE price > 1000000");
            System.out.println("đã giảm giá " + updated + " sản phẩm");

            // executeQuery: SELECT → ResultSet
            List<Product> products = new ArrayList<>();
            try (ResultSet rs = st.executeQuery("SELECT id, name, price, stock, created_on FROM product ORDER BY id")) {
                while (rs.next()) {                          // con trỏ bắt đầu TRƯỚC dòng đầu tiên
                    int stock = rs.getInt("stock");           // NULL trong database → trả về 0!
                    Integer stockOrNull = rs.wasNull() ? null : stock;
                    products.add(new Product(
                            rs.getLong("id"),
                            rs.getString("name"),
                            rs.getLong("price"),
                            stockOrNull,
                            rs.getObject("created_on", LocalDate.class)));   // JDBC 4.2: đọc thẳng kiểu java.time
                }
            }
            products.forEach(System.out::println);

            // Hàm gộp
            try (ResultSet rs = st.executeQuery("SELECT COUNT(*), SUM(price) FROM product")) {
                rs.next();
                System.out.println(rs.getInt(1) + " sản phẩm, tổng giá " + rs.getLong(2));  // cột đánh số từ 1
            }
        }   // đóng theo thứ tự ngược: Statement trước, Connection sau
    }
}
```

## Ba cách thực thi

| Method | Dùng cho | Trả về |
|---|---|---|
| `executeQuery(sql)` | `SELECT` | `ResultSet` |
| `executeUpdate(sql)` | `INSERT`, `UPDATE`, `DELETE`, DDL | `int`: số dòng bị ảnh hưởng |
| `execute(sql)` | Câu lệnh bất kỳ, không biết trước loại | `boolean`: `true` nếu kết quả là `ResultSet` |

## ResultSet

- Con trỏ bắt đầu **trước dòng đầu tiên**. Mỗi lần `next()` dời xuống một dòng, và trả về `false` khi hết.
- Đọc cột theo **tên** (`getString("name")`, dễ đọc) hoặc theo **số thứ tự bắt đầu từ 1** (`getString(1)`).
- Mặc định, `ResultSet` chỉ đi **tiến** (`TYPE_FORWARD_ONLY`) và **chỉ đọc** (`CONCUR_READ_ONLY`). Có thể tạo loại cuộn được hoặc sửa được, nhưng hiếm khi cần.
- Driver có thể đọc kết quả **theo từng đợt** (`setFetchSize`) thay vì nạp tất cả vào bộ nhớ, quan trọng khi truy vấn hàng triệu dòng.

:::caution[Bẫy thường gặp]
- **`getInt`, `getLong`, `getDouble` trả về `0` khi giá trị là `NULL`.** Không phân biệt được "0" với "không có giá trị". Gọi `rs.wasNull()` ngay sau đó, hoặc dùng `rs.getObject("stock", Integer.class)` để nhận `null`.
- **Cột đánh số từ 1**, không phải từ 0.
- **Quên đóng `Connection`** là lỗi nghiêm trọng: số kết nối của database có giới hạn, và pool sẽ cạn ("Connection is not available, request timed out"). Luôn dùng try-with-resources. Đóng `Connection` cũng đóng các `Statement` và `ResultSet` của nó, nhưng nên đóng sớm từng cái khi dùng xong.
- **Ghép chuỗi vào SQL** dẫn tới SQL injection. Với dữ liệu có tham số, luôn dùng `PreparedStatement` (bài sau).
:::

## Connection pool

Mở một kết nối database **rất tốn kém**: kết nối TCP, xác thực, khởi tạo phiên làm việc, mất từ vài tới vài chục mili giây. Mỗi request lại mở một kết nối mới thì chậm, và khi tải cao còn làm database quá tải vì quá nhiều kết nối.

**Connection pool** mở sẵn một số kết nối và cho **mượn lại**. `connection.close()` trên kết nối lấy từ pool **không đóng thật**, mà trả kết nối về pool.

- Spring Boot dùng **HikariCP** làm pool mặc định. Cấu hình chính: `maximum-pool-size` (mặc định 10), `connection-timeout`, `max-lifetime`.
- Pool lớn hơn **không có nghĩa là nhanh hơn**: database chỉ xử lý song song được một số lượng câu lệnh nhất định (gần với số nhân CPU của máy database). Hàng trăm kết nối đồng thời chỉ khiến database tốn thêm chi phí chuyển đổi.

## JDBC nằm ở đâu?

```mermaid
flowchart TB
  JPA["Spring Data JPA / Hibernate<br/>làm việc với entity, tự sinh SQL"] --> JDBC
  JT["Spring JdbcTemplate<br/>bạn viết SQL, Spring lo mở đóng kết nối và exception"] --> JDBC
  JDBC["JDBC API"] --> Pool["Connection pool (HikariCP)"] --> DB[("Database")]
```

Dù bạn dùng JPA hay `JdbcTemplate`, bên dưới **luôn là JDBC**. Hiểu JDBC giúp bạn đọc được log SQL, hiểu lỗi kết nối, cấu hình pool, và hiểu `@Transactional` thực ra làm gì (bài [Transaction](./03-transaction-batch.md)).

## Tự kiểm tra

<details>
<summary>Gọi rs.getString("name") trước khi gọi rs.next() lần nào thì sao?</summary>

Ném `SQLException`, vì con trỏ đang ở trước dòng đầu tiên, chưa trỏ vào dòng nào. Phải gọi `next()` (và kiểm tra nó trả về `true`) trước khi đọc.
</details>

<details>
<summary>Gọi close() trên Connection lấy từ HikariCP thì kết nối TCP tới database có bị đóng không?</summary>

Không. Connection bạn nhận được là một object bọc bên ngoài kết nối thật (một proxy). `close()` chỉ trả kết nối thật về pool để request khác dùng lại. Pool tự quyết định khi nào đóng kết nối thật, ví dụ khi quá `max-lifetime`.
</details>

## Thực hành

### 1. Đoán kết quả

Các bài trong phần này chạy kèm file JAR của H2, giống demo ở trên: `java -cp h2-2.4.240.jar TenFile.java`.

```java title="JdbcPredict.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

public class JdbcPredict {
    public static void main(String[] args) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:a"); Statement st = c.createStatement()) {
            st.execute("CREATE TABLE item (id INT PRIMARY KEY, price INT)");
            System.out.println(st.executeUpdate("INSERT INTO item VALUES (1, 10), (2, NULL), (3, 20)"));   // (1)
            System.out.println(st.executeUpdate("UPDATE item SET price = 0 WHERE id = 99"));               // (2)
            try (ResultSet rs = st.executeQuery("SELECT COUNT(*), COUNT(price), SUM(price) FROM item")) {
                rs.next();
                System.out.println(rs.getInt(1) + " " + rs.getInt(2) + " " + rs.getInt(3));                // (3)
            }
            try (ResultSet rs = st.executeQuery("SELECT SUM(price) FROM item WHERE id > 50")) {
                System.out.println(rs.next() + " " + rs.getInt(1) + " " + rs.wasNull());                   // (4)
            }
            try (ResultSet rs = st.executeQuery("SELECT id FROM item WHERE id > 50")) {
                System.out.println(rs.next());                                                             // (5)
            }
            try (ResultSet rs = st.executeQuery("SELECT id FROM item")) {
                rs.getInt(1);
            } catch (SQLException e) {
                System.out.println("chưa gọi next()");                                                     // (6)
            }
        }
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:a"); Statement st = c.createStatement()) {
            st.executeQuery("SELECT * FROM item");
        } catch (SQLException e) {
            System.out.println("bảng không còn");                                                          // (7)
        }
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
3
0
3 2 30
true 0 true
false
chưa gọi next()
bảng không còn
```

- (2) Không có dòng nào khớp thì trả về 0, **không** ném lỗi. Nên kiểm tra số này khi cập nhật theo id.
- (3) `COUNT(*)` đếm dòng, `COUNT(price)` bỏ qua `NULL`.
- (4) Hàm gộp luôn trả về đúng một dòng. Tổng của không dòng nào là `NULL`, và `getInt` biến nó thành 0.
- (5) Truy vấn thường thì không có dòng nào.
- (7) Database H2 trong bộ nhớ biến mất khi kết nối cuối cùng đóng lại.
</details>

### 2. Sửa lỗi

Lấy từng khách hàng rồi đếm đơn của họ. Chương trình lỗi sau khách đầu tiên.

```java title="SharedStatement.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

public class SharedStatement {
    public static void main(String[] args) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:b"); Statement st = c.createStatement()) {
            st.execute("CREATE TABLE customer (id INT, name VARCHAR(20))");
            st.execute("CREATE TABLE orders (customer_id INT)");
            st.execute("INSERT INTO customer VALUES (1, 'An'), (2, 'Bình')");
            st.execute("INSERT INTO orders VALUES (1), (1), (2)");
            ResultSet customers = st.executeQuery("SELECT id, name FROM customer ORDER BY id");
            while (customers.next()) {
                String name = customers.getString("name");
                ResultSet count = st.executeQuery(
                        "SELECT COUNT(*) FROM orders WHERE customer_id = " + customers.getInt("id"));
                count.next();
                System.out.println(name + ": " + count.getInt(1) + " đơn");
            }
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Mỗi `Statement` chỉ có một `ResultSet` đang mở. Chạy truy vấn mới trên cùng `Statement` sẽ tự đóng `ResultSet` trước.

Dùng hai `Statement` là hết lỗi, nhưng vẫn phải chạy một câu SQL cho mỗi khách. Gộp bằng `JOIN` chỉ cần một câu. Đây là vấn đề **N+1 query**, bạn sẽ gặp lại khi học JPA.

```java
String sql = """
        SELECT c.name, COUNT(o.customer_id) AS total
        FROM customer c LEFT JOIN orders o ON o.customer_id = c.id
        GROUP BY c.id, c.name ORDER BY c.id""";
try (ResultSet rs = st.executeQuery(sql)) {
    while (rs.next()) System.out.println(rs.getString("name") + ": " + rs.getInt("total") + " đơn");
}
```
</details>

### 3. Tự viết

Viết hai hàm dùng chung: `queryList` chuyển từng dòng thành object, `queryOne` trả về `Optional`. Tài nguyên phải được đóng.

```java title="MiniJdbcTemplate.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

public class MiniJdbcTemplate {
    @FunctionalInterface
    interface RowMapper<T> { T map(ResultSet rs) throws SQLException; }

    record Product(long id, String name, Integer stock) { }

    static final RowMapper<Product> PRODUCT = rs ->
            new Product(0, "", 0);    // TODO: stock có thể là NULL

    static <T> List<T> queryList(Connection c, String sql, RowMapper<T> mapper) throws SQLException {
        return List.of();    // TODO
    }

    /** Không có dòng nào thì rỗng, nhiều hơn một dòng thì ném IllegalStateException. */
    static <T> Optional<T> queryOne(Connection c, String sql, RowMapper<T> mapper) throws SQLException {
        return Optional.empty();    // TODO
    }

    static String tooMany(Connection c) throws SQLException {
        try {
            queryOne(c, "SELECT * FROM product", PRODUCT);
            return "không lỗi";
        } catch (IllegalStateException e) {
            return "nhiều dòng";
        }
    }

    public static void main(String[] args) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:c"); Statement st = c.createStatement()) {
            st.execute("CREATE TABLE product (id BIGINT PRIMARY KEY, name VARCHAR(50), stock INT)");
            st.execute("INSERT INTO product VALUES (1, 'Bút', 0), (2, 'Vở', NULL)");
            check("danh sách, phân biệt 0 và NULL",
                    List.of(new Product(1, "Bút", 0), new Product(2, "Vở", null)),
                    queryList(c, "SELECT * FROM product ORDER BY id", PRODUCT));
            check("một dòng", Optional.of(new Product(1, "Bút", 0)),
                    queryOne(c, "SELECT * FROM product WHERE id = 1", PRODUCT));
            check("không có", Optional.empty(), queryOne(c, "SELECT * FROM product WHERE id = 9", PRODUCT));
            check("nhiều dòng", "nhiều dòng", tooMany(c));
            check("mapper đơn giản", List.of("BÚT", "VỞ"),
                    queryList(c, "SELECT name FROM product ORDER BY id", rs -> rs.getString(1).toUpperCase()));
        }
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `rs.getObject("stock", Integer.class)` trả về `null` khi giá trị là `NULL`.
- `queryOne` có thể gọi lại `queryList`.
</details>

<details>
<summary>Lời giải</summary>

Đây là ý tưởng của `JdbcTemplate` trong Spring: phần mở, đóng, lặp viết một lần, bạn chỉ viết câu SQL và cách chuyển một dòng. Các câu SQL ở đây là chuỗi cố định. Khi có tham số thì cần `PreparedStatement`, ở bài sau.

```java
new Product(rs.getLong("id"), rs.getString("name"), rs.getObject("stock", Integer.class));

static <T> List<T> queryList(Connection c, String sql, RowMapper<T> mapper) throws SQLException {
    try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
        List<T> result = new ArrayList<>();
        while (rs.next()) result.add(mapper.map(rs));
        return result;
    }
}

/** Không có dòng nào thì rỗng, nhiều hơn một dòng thì ném IllegalStateException. */
static <T> Optional<T> queryOne(Connection c, String sql, RowMapper<T> mapper) throws SQLException {
    List<T> rows = queryList(c, sql, mapper);
    if (rows.size() > 1) throw new IllegalStateException("Có " + rows.size() + " dòng, mong đợi 1");
    return rows.stream().findFirst();
}
```
</details>

## Tóm tắt 30 giây

> JDBC là bộ interface chuẩn (`Connection`, `Statement`, `ResultSet`), và mỗi database cung cấp driver cài đặt chúng. `executeQuery` cho `SELECT` và trả về `ResultSet`, `executeUpdate` cho thao tác ghi và trả về số dòng bị ảnh hưởng. `ResultSet` bắt đầu trước dòng đầu tiên, cột đánh số từ 1, và `getInt` trả về 0 khi giá trị là NULL nên phải kiểm tra `wasNull()`. Luôn đóng tài nguyên bằng try-with-resources. Mở kết nối tốn kém nên dùng connection pool (HikariCP). JPA và `JdbcTemplate` đều chạy trên JDBC.

## Nguồn tham khảo

- [Jenkov: JDBC Overview](https://jenkov.com/tutorials/jdbc/overview.html)
- [Jenkov: JDBC Connection](https://jenkov.com/tutorials/jdbc/connection.html)
- [Jenkov: JDBC: Query the Database](https://jenkov.com/tutorials/jdbc/query.html)
- [Jenkov: JDBC Statement](https://jenkov.com/tutorials/jdbc/statement.html)
- [Jenkov: JDBC ResultSet](https://jenkov.com/tutorials/jdbc/resultset.html)

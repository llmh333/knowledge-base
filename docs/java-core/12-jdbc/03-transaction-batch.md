---
title: "Transaction và batch update"
sidebar_label: Transaction và batch
description: ACID, autocommit, commit và rollback bằng JDBC, các mức cô lập và hiện tượng dirty read, non-repeatable read, phantom read, @Transactional của Spring làm gì bên dưới, batch update.
tags: [jdbc, database, transaction]
---

## Câu hỏi tự hỏi

- Transaction là gì? ACID là gì?
- Viết code chuyển tiền giữa hai tài khoản bằng JDBC, đảm bảo không mất tiền khi có lỗi.
- Có những mức isolation nào? Mỗi mức tránh được hiện tượng gì?
- `@Transactional` của Spring làm gì bên dưới?
- Chèn 100.000 dòng thế nào cho nhanh?

## Transaction và ACID

**Transaction** là một nhóm thao tác được coi như **một đơn vị**: hoặc tất cả thành công, hoặc không có gì thay đổi. Ví dụ chuyển tiền: trừ tiền tài khoản A **và** cộng tiền tài khoản B. Nếu bước hai lỗi mà bước một đã lưu, tiền biến mất.

| Tính chất | Ý nghĩa |
|---|---|
| **A**tomicity (nguyên tử) | Tất cả hoặc không có gì. Lỗi giữa chừng thì rollback toàn bộ |
| **C**onsistency (nhất quán) | Dữ liệu luôn thỏa các ràng buộc (khóa ngoại, `CHECK`, `UNIQUE`) trước và sau transaction |
| **I**solation (cô lập) | Các transaction chạy đồng thời không thấy trạng thái dở dang của nhau (ở mức độ tùy theo isolation level) |
| **D**urability (bền vững) | Đã commit thì không mất, kể cả khi server sập ngay sau đó |

## Transaction trong JDBC

Mặc định, `Connection` ở chế độ **autocommit**: **mỗi câu lệnh là một transaction riêng** và được commit ngay. Muốn gộp nhiều câu lệnh:

```java
conn.setAutoCommit(false);           // bắt đầu quản lý transaction thủ công
try {
    // ... nhiều câu lệnh
    conn.commit();                   // lưu tất cả
} catch (Exception e) {
    conn.rollback();                 // hủy tất cả
    throw e;
} finally {
    conn.setAutoCommit(true);        // trả lại trạng thái cũ, quan trọng khi dùng pool
}
```

## Ví dụ: chuyển tiền, mức isolation, batch

```java title="TransactionDemo.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

public class TransactionDemo {
    static final String URL = "jdbc:h2:mem:bank;DB_CLOSE_DELAY=-1";   // giữ database sống để nhiều kết nối dùng chung

    static void transfer(Connection conn, long from, long to, long amount) throws SQLException {
        conn.setAutoCommit(false);
        try (PreparedStatement debit = conn.prepareStatement("UPDATE account SET balance = balance - ? WHERE id = ?");
             PreparedStatement credit = conn.prepareStatement("UPDATE account SET balance = balance + ? WHERE id = ?")) {
            debit.setLong(1, amount);
            debit.setLong(2, from);
            debit.executeUpdate();

            if (balance(conn, from) < 0) {                       // lỗi nghiệp vụ giữa chừng
                throw new IllegalStateException("không đủ số dư");
            }

            credit.setLong(1, amount);
            credit.setLong(2, to);
            credit.executeUpdate();
            conn.commit();
            System.out.println("  chuyển " + amount + ": COMMIT");
        } catch (SQLException | RuntimeException e) {
            conn.rollback();                                     // bước trừ tiền ở trên cũng bị hủy
            System.out.println("  chuyển " + amount + ": ROLLBACK (" + e.getMessage() + ")");
        } finally {
            conn.setAutoCommit(true);
        }
    }

    static long balance(Connection conn, long id) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement("SELECT balance FROM account WHERE id = ?")) {
            ps.setLong(1, id);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                return rs.getLong(1);
            }
        }
    }

    public static void main(String[] args) throws SQLException {
        try (Connection conn = DriverManager.getConnection(URL, "sa", "")) {
            try (Statement st = conn.createStatement()) {
                st.execute("CREATE TABLE account (id BIGINT PRIMARY KEY, owner VARCHAR(50), balance BIGINT)");
                st.execute("INSERT INTO account VALUES (1, 'An', 1000), (2, 'Bình', 500)");
            }

            System.out.println("1) Transaction:");
            transfer(conn, 1, 2, 300);
            transfer(conn, 1, 2, 5000);
            System.out.println("  số dư: An = " + balance(conn, 1) + ", Bình = " + balance(conn, 2) + " (tổng vẫn 1500)");

            System.out.println("2) Non-repeatable read:");
            readTwice(Connection.TRANSACTION_READ_COMMITTED);
            readTwice(Connection.TRANSACTION_REPEATABLE_READ);

            System.out.println("3) Batch insert 20.000 dòng:");
            try (Statement st = conn.createStatement()) {
                st.execute("CREATE TABLE log (id BIGINT AUTO_INCREMENT PRIMARY KEY, msg VARCHAR(100))");
            }
            long t1 = System.nanoTime();
            try (PreparedStatement ps = conn.prepareStatement("INSERT INTO log (msg) VALUES (?)")) {
                for (int i = 0; i < 20_000; i++) {                 // từng câu, mỗi câu tự commit
                    ps.setString(1, "dòng " + i);
                    ps.executeUpdate();
                }
            }
            long t2 = System.nanoTime();
            conn.setAutoCommit(false);
            try (PreparedStatement ps = conn.prepareStatement("INSERT INTO log (msg) VALUES (?)")) {
                for (int i = 0; i < 20_000; i++) {
                    ps.setString(1, "dòng " + i);
                    ps.addBatch();                                // gom lại
                    if ((i + 1) % 1000 == 0) ps.executeBatch();   // gửi từng lô 1000 câu
                }
                ps.executeBatch();                                // phần còn lại
                conn.commit();
            } finally {
                conn.setAutoCommit(true);
            }
            long t3 = System.nanoTime();
            System.out.printf("  từng câu: %d ms, batch trong 1 transaction: %d ms%n", (t2 - t1) / 1_000_000, (t3 - t2) / 1_000_000);
        }
    }

    // Transaction A đọc số dư 2 lần, giữa hai lần transaction B sửa và commit
    static void readTwice(int isolation) throws SQLException {
        try (Connection a = DriverManager.getConnection(URL, "sa", "");
             Connection b = DriverManager.getConnection(URL, "sa", "")) {
            a.setTransactionIsolation(isolation);
            a.setAutoCommit(false);
            long first = balance(a, 2);
            try (Statement st = b.createStatement()) {
                st.executeUpdate("UPDATE account SET balance = balance + 100 WHERE id = 2");   // B tự commit
            }
            long second = balance(a, 2);
            a.commit();
            String name = isolation == Connection.TRANSACTION_READ_COMMITTED ? "READ COMMITTED " : "REPEATABLE READ";
            System.out.println("  " + name + ": lần 1 = " + first + ", lần 2 = " + second);
        }
    }
}
```

## Mức cô lập (isolation level)

Khi nhiều transaction chạy đồng thời, có thể xảy ra ba hiện tượng:

| Hiện tượng | Mô tả |
|---|---|
| **Dirty read** | Đọc được dữ liệu transaction khác **chưa commit** (và có thể bị rollback sau đó) |
| **Non-repeatable read** | Đọc **cùng một dòng** hai lần trong một transaction, nhận hai giá trị khác nhau vì transaction khác đã sửa và commit ở giữa |
| **Phantom read** | Chạy **cùng một câu truy vấn** hai lần, lần sau xuất hiện thêm (hoặc mất đi) dòng vì transaction khác đã thêm hoặc xóa |

| Isolation level | Dirty read | Non-repeatable read | Phantom read |
|---|---|---|---|
| `READ UNCOMMITTED` | Có thể | Có thể | Có thể |
| `READ COMMITTED` | **Không** | Có thể | Có thể |
| `REPEATABLE READ` | Không | **Không** | Có thể (theo chuẩn SQL) |
| `SERIALIZABLE` | Không | Không | **Không** |

Mức càng cao càng an toàn nhưng càng giảm khả năng chạy đồng thời. Mặc định: **PostgreSQL, Oracle, SQL Server là `READ COMMITTED`**, **MySQL InnoDB là `REPEATABLE READ`** (và InnoDB còn chặn được phần lớn phantom read nhờ MVCC và gap lock).

Isolation level **không** thay thế cho khóa khi cần "đọc rồi sửa" an toàn. Ví dụ trừ kho: hai transaction cùng đọc "còn 1" rồi cùng trừ. Cần `SELECT ... FOR UPDATE` (khóa bi quan), cột `version` (khóa lạc quan, `@Version` trong JPA), hoặc viết thành một câu `UPDATE ... SET stock = stock - 1 WHERE id = ? AND stock > 0`.

## @Transactional của Spring làm gì?

`@Transactional` (qua proxy, xem bài [Dynamic proxy](../11-reflection/02-dynamic-proxy.md)) làm đúng những gì bạn viết tay ở trên:

1. Lấy một `Connection` từ pool, gọi `setAutoCommit(false)`, đặt isolation nếu có cấu hình.
2. **Gắn connection vào thread hiện tại** (qua `ThreadLocal`, xem bài [ThreadLocal](../08-concurrency/05-threadlocal.md)), nên mọi repository và `JdbcTemplate` được gọi bên trong method đều dùng **cùng một connection**.
3. Method chạy xong thì `commit()`. Nếu ném exception thì `rollback()`.
4. Trả connection về pool.

:::caution[Bẫy thường gặp]
- **Mặc định, Spring chỉ rollback với `RuntimeException` và `Error`**, không rollback với checked exception (như `IOException`, hay exception nghiệp vụ kế thừa `Exception`). Dùng `@Transactional(rollbackFor = Exception.class)` nếu cần.
- **Bắt exception rồi không ném lại** bên trong method `@Transactional` thì Spring không biết có lỗi và vẫn commit.
- **Transaction giữ connection suốt thời gian chạy.** Gọi API bên ngoài hay xử lý lâu bên trong `@Transactional` sẽ chiếm connection, dễ làm cạn pool. Giữ transaction ngắn.
- Sau `setAutoCommit(false)` mà quên `commit()`, khi đóng connection, các thay đổi có thể bị rollback (tùy driver). Với pool, connection mang trạng thái lạ trả về cho request sau.
:::

## Batch update

Mỗi câu lệnh là một **lượt đi về qua mạng** tới database, cộng thêm một lần commit (ghi xuống đĩa) nếu ở chế độ autocommit. Chèn 100.000 dòng bằng 100.000 lần gọi riêng là 100.000 lượt đi về.

Trong demo, H2 chạy ngay trong bộ nhớ của JVM, không có mạng và không ghi xuống đĩa, nên batch chỉ nhanh hơn khoảng vài lần. Với database thật qua mạng, khoảng cách thường lên tới hàng chục lần.

**Batch** gom nhiều câu lệnh (`addBatch()`) rồi gửi cùng lúc (`executeBatch()`). Kết hợp với **một transaction** thì chỉ commit một lần. Lưu ý:

- Chia thành từng lô (ví dụ 500 hoặc 1000 câu), tránh giữ quá nhiều trong bộ nhớ.
- `executeBatch()` trả về `int[]`: số dòng bị ảnh hưởng của từng câu.
- **Hibernate**: bật `spring.jpa.properties.hibernate.jdbc.batch_size=500`. Nhưng entity dùng `GenerationType.IDENTITY` (auto increment) **làm Hibernate tắt batch insert**, vì nó phải chạy từng câu `INSERT` để lấy id. Dùng `SEQUENCE` nếu database hỗ trợ.

## Tự kiểm tra

<details>
<summary>Method @Transactional bắt một exception kế thừa Exception (checked) và ném lại. Transaction có rollback không?</summary>

Không, mặc định Spring commit với checked exception. Phải khai báo `@Transactional(rollbackFor = ...)`, hoặc cho exception nghiệp vụ kế thừa `RuntimeException`.
</details>

<details>
<summary>Ở mức READ COMMITTED, hai request cùng đọc "kho còn 1" rồi cùng UPDATE stock = 0 và tạo đơn. Chuyện gì xảy ra và sửa thế nào?</summary>

Cả hai đơn được tạo trong khi chỉ có 1 sản phẩm (lost update, bán vượt kho). READ COMMITTED không ngăn được việc này. Sửa bằng một câu cập nhật có điều kiện `UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0` rồi kiểm tra số dòng bị ảnh hưởng, hoặc `SELECT ... FOR UPDATE`, hoặc khóa lạc quan với cột version.
</details>

## Thực hành

### 1. Đoán kết quả

Kết nối A chưa commit thì kết nối B thấy gì?

```java title="VisibilityPredict.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Savepoint;
import java.sql.Statement;

public class VisibilityPredict {
    static int count(Connection c) throws SQLException {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM log")) {
            rs.next();
            return rs.getInt(1);
        }
    }

    static void insert(Connection c) throws SQLException {
        try (Statement st = c.createStatement()) { st.executeUpdate("INSERT INTO log VALUES (1)"); }
    }

    public static void main(String[] args) throws SQLException {
        try (Connection a = DriverManager.getConnection("jdbc:h2:mem:v"); Connection b = DriverManager.getConnection("jdbc:h2:mem:v")) {
            try (Statement st = a.createStatement()) { st.execute("CREATE TABLE log (x INT)"); }
            insert(a);
            System.out.println(count(a) + " " + count(b));       // (1)
            a.setAutoCommit(false);
            insert(a);
            System.out.println(count(a) + " " + count(b));       // (2)
            Savepoint sp = a.setSavepoint();
            insert(a);
            insert(a);
            a.rollback(sp);
            System.out.println(count(a) + " " + count(b));       // (3)
            a.commit();
            System.out.println(count(a) + " " + count(b));       // (4)
            insert(a);
            a.rollback();
            System.out.println(count(a) + " " + count(b));       // (5)
            insert(a);
            a.setAutoCommit(true);
            System.out.println(count(a) + " " + count(b));       // (6)
        }
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
1 1
2 1
2 1
2 2
2 2
3 3
```

- (1) Mặc định, mỗi câu lệnh tự commit ngay.
- (2) A thấy thay đổi của chính mình, B thì chưa.
- (3) Quay về savepoint chỉ hủy phần sau nó. Dòng thêm trước savepoint vẫn còn, nhưng chưa commit.
- (6) Bật lại auto-commit khi đang có transaction dở thì nó được **commit**, không phải hủy. Đây là lý do phải `rollback()` rõ ràng khi có lỗi.
</details>

### 2. Sửa lỗi

Hai người cùng rút tiền từ tài khoản 100: một người rút 30, một người rút 50. Số dư cuối phải là 20.

```java title="LostUpdate.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

public class LostUpdate {
    static int balance(Connection c) throws SQLException {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("SELECT balance FROM account")) {
            rs.next();
            return rs.getInt(1);
        }
    }

    static int update(Connection c, String sql) throws SQLException {
        try (Statement st = c.createStatement()) { return st.executeUpdate(sql); }
    }

    public static void main(String[] args) throws SQLException {
        try (Connection a = DriverManager.getConnection("jdbc:h2:mem:l"); Connection b = DriverManager.getConnection("jdbc:h2:mem:l")) {
            update(a, "CREATE TABLE account (balance INT)");
            update(a, "INSERT INTO account VALUES (100)");
            int seenByA = balance(a);           // cả hai cùng đọc trước khi ai kịp ghi
            int seenByB = balance(b);
            update(a, "UPDATE account SET balance = " + (seenByA - 30));
            update(b, "UPDATE account SET balance = " + (seenByB - 50));
            System.out.println("Số dư: " + balance(a) + " (mong đợi 20)");
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Đọc ra, tính trong Java rồi ghi đè là race condition, chỉ khác là nó xảy ra ở database. Lần ghi sau xóa mất lần ghi trước, gọi là **lost update**. Đặt cả hai vào transaction với mức `READ COMMITTED` mặc định cũng không đủ.

Để database tự tính trong một câu `UPDATE` thì an toàn, vì dòng được khóa khi cập nhật. Số dòng trả về cho biết có đủ tiền hay không. Khi logic phức tạp hơn, dùng `SELECT ... FOR UPDATE` hoặc cột phiên bản.

```java
int doneA = update(a, "UPDATE account SET balance = balance - 30 WHERE balance >= 30");
int doneB = update(b, "UPDATE account SET balance = balance - 50 WHERE balance >= 50");
if (doneA == 0 || doneB == 0) System.out.println("Có người không đủ tiền");
```
</details>

### 3. Tự viết

Viết `inTransaction`: chạy một khối việc, thành công thì commit, có exception thì rollback và ném lại nguyên vẹn. Luôn trả kết nối về trạng thái cũ.

```java title="TxTemplate.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

public class TxTemplate {
    @FunctionalInterface
    interface Work<T> { T run(Connection c) throws SQLException; }

    static <T> T inTransaction(Connection c, Work<T> work) throws SQLException {
        return work.run(c);    // TODO
    }

    static int update(Connection c, String sql) throws SQLException {
        try (Statement st = c.createStatement()) { return st.executeUpdate(sql); }
    }

    static String balances(Connection c) throws SQLException {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("SELECT balance FROM account ORDER BY id")) {
            rs.next();
            int first = rs.getInt(1);
            rs.next();
            return first + " " + rs.getInt(1);
        }
    }

    public static void main(String[] args) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:t")) {
            update(c, "CREATE TABLE account (id INT PRIMARY KEY, balance INT)");
            update(c, "INSERT INTO account VALUES (1, 100), (2, 0)");

            int rows = inTransaction(c, x -> update(x, "UPDATE account SET balance = balance - 40 WHERE id = 1")
                    + update(x, "UPDATE account SET balance = balance + 40 WHERE id = 2"));
            check("trả về kết quả", 2, rows);
            check("đã commit", "60 40", balances(c));

            String error = "không lỗi";
            try {
                inTransaction(c, x -> {
                    update(x, "UPDATE account SET balance = balance - 60 WHERE id = 1");
                    throw new IllegalStateException("mất điện");
                });
            } catch (IllegalStateException e) {
                error = e.getMessage();
            }
            check("ném lại đúng exception", "mất điện", error);
            check("đã rollback", "60 40", balances(c));
            check("trả lại auto-commit", true, c.getAutoCommit());

            try {
                inTransaction(c, x -> {
                    update(x, "UPDATE account SET balance = 0 WHERE id = 1");
                    return update(x, "INSERT INTO account VALUES (2, 5)");      // trùng khóa chính
                });
            } catch (SQLException e) {
                error = "SQLException";
            }
            check("lỗi SQL cũng rollback", "SQLException 60 40", error + " " + balances(c));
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

- Thứ tự: nhớ trạng thái cũ, tắt auto-commit, chạy, commit. Lỗi thì rollback rồi ném lại. `finally` trả lại trạng thái.
- Rollback phải xảy ra **trước** khi bật lại auto-commit, nếu không phần dở dang sẽ được commit.
</details>

<details>
<summary>Lời giải</summary>

`TransactionTemplate` và `@Transactional` của Spring làm đúng việc này. Điểm khác: Spring mặc định **không** rollback với checked exception, còn bản này thì có.

```java
boolean before = c.getAutoCommit();
c.setAutoCommit(false);
try {
    T result = work.run(c);
    c.commit();
    return result;
} catch (SQLException | RuntimeException | Error e) {
    try {
        c.rollback();
    } catch (SQLException rollbackError) {
        e.addSuppressed(rollbackError);      // không để lỗi rollback che mất lỗi gốc
    }
    throw e;
} finally {
    c.setAutoCommit(before);
}
```
</details>

## Tóm tắt 30 giây

> Transaction gộp nhiều thao tác thành một đơn vị theo ACID. JDBC mặc định autocommit, nên muốn gộp thì `setAutoCommit(false)`, `commit()` khi thành công, `rollback()` khi lỗi. Có bốn mức isolation, từ READ UNCOMMITTED tới SERIALIZABLE, lần lượt chặn dirty read, non-repeatable read, phantom read. PostgreSQL mặc định READ COMMITTED, MySQL mặc định REPEATABLE READ. `@Transactional` của Spring làm đúng các bước JDBC đó và gắn connection vào thread, chỉ rollback với unchecked exception theo mặc định. Batch gom nhiều câu lệnh để giảm số lượt đi về, nên kết hợp với một transaction và chia lô.

## Nguồn tham khảo

- [Jenkov: JDBC: Transactions](https://jenkov.com/tutorials/jdbc/transaction.html)
- [Jenkov: JDBC Batch Updates](https://jenkov.com/tutorials/jdbc/batchupdate.html)

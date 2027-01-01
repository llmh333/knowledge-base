---
title: "PreparedStatement và SQL injection"
sidebar_label: PreparedStatement
description: SQL injection hoạt động thế nào, PreparedStatement chống injection ra sao, lợi ích về hiệu năng, những thứ không truyền tham số được như tên cột và ORDER BY, LIKE, IN, lấy id tự sinh, injection trong JPA.
tags: [jdbc, database, security]
---

## Câu hỏi tự hỏi

- SQL injection là gì? Cho ví dụ.
- `PreparedStatement` chống SQL injection như thế nào?
- `Statement` và `PreparedStatement` khác nhau thế nào?
- Dùng JPA rồi thì còn bị SQL injection không?

## SQL injection: dữ liệu biến thành lệnh

Khi **ghép chuỗi** dữ liệu người dùng nhập vào câu SQL, kẻ tấn công có thể nhập một chuỗi **chứa cả cú pháp SQL**, làm thay đổi ý nghĩa của câu lệnh.

```java
String sql = "SELECT * FROM users WHERE username = '" + username + "' AND password = '" + password + "'";
```

Nếu nhập `username = admin' --`, câu SQL trở thành:

```sql
SELECT * FROM users WHERE username = 'admin' --' AND password = '...'
```

`--` là chú thích trong SQL, nên phần kiểm tra mật khẩu bị bỏ qua và kẻ tấn công đăng nhập được với tài khoản admin. Các biến thể khác có thể đọc toàn bộ bảng (`' OR '1'='1`), xóa dữ liệu, hay đọc bảng khác (`UNION SELECT`).

## PreparedStatement: tách lệnh khỏi dữ liệu

```java
String sql = "SELECT * FROM users WHERE username = ? AND password = ?";
try (PreparedStatement ps = conn.prepareStatement(sql)) {
    ps.setString(1, username);    // tham số đánh số từ 1
    ps.setString(2, password);
    try (ResultSet rs = ps.executeQuery()) { ... }
}
```

Câu SQL có các **dấu `?`** được gửi tới database và **phân tích cú pháp trước**. Giá trị được gửi **riêng**, và database luôn coi chúng là **dữ liệu**, không bao giờ là một phần của câu lệnh. Dù người dùng nhập `admin' --`, database chỉ tìm một user có tên đúng là chuỗi `admin' --`.

```java title="SqlInjectionDemo.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.Set;

public class SqlInjectionDemo {
    static Connection conn;

    // ❌ Ghép chuỗi: bị SQL injection
    static boolean loginUnsafe(String user, String pass) throws SQLException {
        String sql = "SELECT COUNT(*) FROM users WHERE username = '" + user + "' AND password = '" + pass + "'";
        System.out.println("    SQL thực thi: " + sql);
        try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            return rs.getInt(1) > 0;
        }
    }

    // ✅ PreparedStatement
    static boolean loginSafe(String user, String pass) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement("SELECT COUNT(*) FROM users WHERE username = ? AND password = ?")) {
            ps.setString(1, user);
            ps.setString(2, pass);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                return rs.getInt(1) > 0;
            }
        }
    }

    // Tên cột KHÔNG truyền bằng ? được: dùng danh sách cho phép (whitelist)
    static final Set<String> SORTABLE = Set.of("username", "created_at");
    static List<String> listUsers(String sortBy, String keyword) throws SQLException {
        if (!SORTABLE.contains(sortBy)) throw new IllegalArgumentException("không cho sắp xếp theo: " + sortBy);
        String sql = "SELECT username FROM users WHERE username LIKE ? ORDER BY " + sortBy;
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, "%" + keyword + "%");          // ký tự % nằm trong GIÁ TRỊ, không nằm trong SQL
            try (ResultSet rs = ps.executeQuery()) {
                List<String> names = new java.util.ArrayList<>();
                while (rs.next()) names.add(rs.getString(1));
                return names;
            }
        }
    }

    public static void main(String[] args) throws SQLException {
        conn = DriverManager.getConnection("jdbc:h2:mem:inject", "sa", "");
        try (Statement st = conn.createStatement()) {
            st.execute("CREATE TABLE users (id BIGINT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(50), password VARCHAR(50), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
            st.execute("INSERT INTO users (username, password) VALUES ('admin', 'S3cret!'), ('an', '123456'), ('anh', 'abc')");
        }

        String attack = "admin' --";
        System.out.println("Đăng nhập với username = " + attack + ", mật khẩu sai:");
        System.out.println("  không an toàn → đăng nhập được? " + loginUnsafe(attack, "sai"));
        System.out.println("  PreparedStatement → đăng nhập được? " + loginSafe(attack, "sai"));
        System.out.println("  mật khẩu đúng → " + loginSafe("admin", "S3cret!"));

        System.out.println("tìm 'an', sắp theo username: " + listUsers("username", "an"));
        try {
            listUsers("username; DROP TABLE users", "an");
        } catch (IllegalArgumentException e) {
            System.out.println("chặn: " + e.getMessage());
        }

        // Lấy id tự sinh sau khi INSERT
        try (PreparedStatement ps = conn.prepareStatement("INSERT INTO users (username, password) VALUES (?, ?)", Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, "binh");
            ps.setString(2, "xyz");
            ps.executeUpdate();
            try (ResultSet keys = ps.getGeneratedKeys()) {
                keys.next();
                System.out.println("id vừa tạo: " + keys.getLong(1));
            }
        }
        conn.close();
    }
}
```

## Lợi ích khác của PreparedStatement

| | `Statement` | `PreparedStatement` |
|---|---|---|
| SQL injection | Dễ bị nếu ghép chuỗi | **An toàn** với tham số |
| Phân tích câu lệnh | Mỗi lần thực thi | Database có thể **dùng lại kế hoạch thực thi** khi chạy lại cùng câu SQL với tham số khác |
| Kiểu dữ liệu | Tự chuyển thành chuỗi SQL (dễ sai định dạng ngày, dấu nháy) | `setLong`, `setObject(LocalDate)`... driver lo chuyển đổi |
| Batch | Có | Có, hiệu quả hơn (bài sau) |
| Dùng khi | DDL, câu cố định không tham số | **Mọi câu có tham số** |

## Những thứ không truyền bằng `?` được

Dấu `?` chỉ thay được **giá trị**, không thay được **phần của cú pháp**:

- **Tên bảng, tên cột**, `ORDER BY column`, `ASC`/`DESC`: phải ghép chuỗi, nên bắt buộc kiểm tra theo **danh sách cho phép** (whitelist) như `SORTABLE` trong demo. Không bao giờ ghép thẳng giá trị từ request.
- **`IN (...)` với số phần tử thay đổi**: sinh đúng số dấu `?` (`IN (?, ?, ?)`) rồi set từng giá trị. Một số database hỗ trợ truyền mảng (`= ANY(?)` của PostgreSQL).
- **`LIKE`**: viết `LIKE ?` và đưa ký tự `%` vào **giá trị** (`"%" + keyword + "%"`). Nếu không muốn người dùng tự nhập `%` hay `_` làm ký tự đại diện, phải escape chúng.

:::caution[Bẫy: dùng JPA vẫn có thể bị SQL injection]
JPA chỉ an toàn khi bạn dùng **tham số**. Những cách sau vẫn bị injection:

```java
// ❌ Ghép chuỗi vào JPQL hoặc native query
em.createQuery("SELECT u FROM User u WHERE u.name = '" + name + "'");
em.createNativeQuery("SELECT * FROM users ORDER BY " + sortParam);

// ✅ Dùng tham số
em.createQuery("SELECT u FROM User u WHERE u.name = :name").setParameter("name", name);

@Query("SELECT u FROM User u WHERE u.name = :name")   // Spring Data
List<User> findByName(@Param("name") String name);
```

Với sắp xếp động trong Spring Data, dùng `Sort`/`Pageable` và vẫn nên kiểm tra tên thuộc tính được phép.
:::

## Tự kiểm tra

<details>
<summary>Truyền tên bảng bằng ps.setString(1, "users") cho câu "SELECT * FROM ?" có chạy không?</summary>

Không. Database phải biết tên bảng khi phân tích câu lệnh, trước khi nhận giá trị tham số, nên câu SQL lỗi cú pháp. Tên bảng và tên cột phải ghép chuỗi, và phải kiểm tra bằng whitelist.
</details>

<details>
<summary>Mật khẩu lưu thẳng trong bảng users như demo có ổn không?</summary>

Không, đó chỉ để minh họa SQL injection. Thực tế phải lưu **hash** của mật khẩu bằng thuật toán chuyên dụng (BCrypt, Argon2, ví dụ `BCryptPasswordEncoder` của Spring Security), và so sánh bằng hàm `matches` của thuật toán đó chứ không so sánh trong câu SQL.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="ParamPredict.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

public class ParamPredict {
    static Connection c;

    static int count(String where, String param) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("SELECT COUNT(*) FROM users WHERE " + where)) {
            ps.setString(1, param);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                return rs.getInt(1);
            }
        }
    }

    public static void main(String[] args) throws SQLException {
        c = DriverManager.getConnection("jdbc:h2:mem:p");
        try (Statement st = c.createStatement()) {
            st.execute("CREATE TABLE users (name VARCHAR(30), city VARCHAR(30))");
            st.execute("INSERT INTO users VALUES ('O''Brien', 'HN'), ('an', NULL), ('a_n', 'HCM'), ('100%', 'HN')");
        }
        System.out.println(count("name = ?", "O'Brien"));             // (1)
        System.out.println(count("name = ?", "x' OR '1'='1"));        // (2)
        System.out.println(count("city = ?", null));                  // (3)
        System.out.println(count("name LIKE ?", "a_n"));              // (4)
        System.out.println(count("name LIKE ?", "%"));                // (5)
        System.out.println(count("name LIKE ?", "a%"));               // (6)
        try {
            c.prepareStatement("SELECT * FROM users WHERE name = ?").executeQuery();
        } catch (SQLException e) {
            System.out.println("thiếu tham số");                       // (7)
        }
        c.close();
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
1
0
0
1
4
2
thiếu tham số
```

- (1) Dấu nháy trong tham số không cần xử lý gì. (2) Chuỗi tấn công chỉ là một cái tên không tồn tại.
- (3) `city = NULL` không bao giờ đúng trong SQL, kể cả với dòng có city là `NULL`. Phải viết `city IS NULL`.
- (4) Trong `LIKE`, `_` khớp **một ký tự bất kỳ**, nên `a_n` chỉ khớp chuỗi 3 ký tự. `an` có 2 ký tự nên không khớp.
- (5) `%` khớp mọi thứ. `PreparedStatement` chống injection, nhưng không vô hiệu hóa ký tự đại diện của `LIKE`.
</details>

### 2. Sửa lỗi

Tìm nhiều người dùng theo danh sách tên nhưng không ra ai.

```java title="InClause.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

public class InClause {
    static List<Integer> findIds(Connection c, List<String> names) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("SELECT id FROM users WHERE name IN (?) ORDER BY id")) {
            ps.setString(1, String.join(",", names));
            try (ResultSet rs = ps.executeQuery()) {
                List<Integer> ids = new ArrayList<>();
                while (rs.next()) ids.add(rs.getInt(1));
                return ids;
            }
        }
    }

    public static void main(String[] args) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:q"); Statement st = c.createStatement()) {
            st.execute("CREATE TABLE users (id INT, name VARCHAR(30))");
            st.execute("INSERT INTO users VALUES (1, 'an'), (2, 'binh'), (3, 'chi')");
            System.out.println(findIds(c, List.of("an", "chi")) + " (mong đợi [1, 3])");
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Một dấu `?` là **một giá trị**. Database đi tìm người có tên đúng bằng `"an,chi"`. Cần tạo đủ số dấu `?` theo kích thước danh sách.

Chuỗi SQL có được ghép, nhưng phần ghép chỉ gồm các dấu `?` do chương trình tạo ra, không chứa dữ liệu của người dùng, nên vẫn an toàn.

```java
import java.util.Collections;

if (names.isEmpty()) return List.of();            // IN () là SQL sai cú pháp ở nhiều database
String marks = String.join(", ", Collections.nCopies(names.size(), "?"));
try (PreparedStatement ps = c.prepareStatement("SELECT id FROM users WHERE name IN (" + marks + ") ORDER BY id")) {
    for (int i = 0; i < names.size(); i++) ps.setString(i + 1, names.get(i));
```
</details>

### 3. Tự viết

Viết `search` với các điều kiện tùy chọn: tham số nào `null` thì bỏ qua. Không được ghép giá trị vào SQL. Từ khóa có ký tự `%` hoặc `_` phải được tìm đúng như chữ thường.

```java title="DynamicSearch.java"
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

public class DynamicSearch {
    static List<String> search(Connection c, String keyword, Integer minPrice, Integer maxPrice) throws SQLException {
        return List.of();    // TODO: trả về tên sản phẩm, xếp theo id
    }

    public static void main(String[] args) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:s"); Statement st = c.createStatement()) {
            st.execute("CREATE TABLE product (id INT, name VARCHAR(50), price INT)");
            st.execute("INSERT INTO product VALUES (1, 'sữa 100%', 30), (2, 'nước 100 độ', 20), (3, 'bánh', 50)");
            check("không lọc gì", List.of("sữa 100%", "nước 100 độ", "bánh"), search(c, null, null, null));
            check("theo từ khóa", List.of("sữa 100%", "nước 100 độ"), search(c, "100", null, null));
            check("khoảng giá", List.of("sữa 100%", "bánh"), search(c, null, 25, 50));
            check("mọi điều kiện", List.of("sữa 100%"), search(c, "100", 25, 40));
            check("% là ký tự thường", List.of("sữa 100%"), search(c, "100%", null, null));
            check("_ là ký tự thường", List.of(), search(c, "_", null, null));
            check("thử tấn công", List.of(), search(c, "' OR 1=1 --", null, null));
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

- Giữ song song hai thứ: chuỗi SQL đang dài ra và danh sách tham số, thêm vào cùng lúc.
- `WHERE 1 = 1` giúp mọi điều kiện sau đều bắt đầu bằng `AND`.
- `LIKE ? ESCAPE '!'` khai báo ký tự thoát: `!%` nghĩa là dấu `%` thật.
</details>

<details>
<summary>Lời giải</summary>

Mỗi điều kiện thêm đúng một dấu `?` và một tham số, nên thứ tự không thể lệch. Phải thay `!` trước tiên, nếu không sẽ thoát nhầm những dấu `!` vừa thêm. Trong Spring, `Specification` hoặc Criteria API làm việc này thay bạn.

```java
StringBuilder sql = new StringBuilder("SELECT name FROM product WHERE 1 = 1");
List<Object> params = new ArrayList<>();
if (keyword != null) {
    sql.append(" AND name LIKE ? ESCAPE '!'");
    String escaped = keyword.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    params.add("%" + escaped + "%");
}
if (minPrice != null) {
    sql.append(" AND price >= ?");
    params.add(minPrice);
}
if (maxPrice != null) {
    sql.append(" AND price <= ?");
    params.add(maxPrice);
}
sql.append(" ORDER BY id");
try (PreparedStatement ps = c.prepareStatement(sql.toString())) {
    for (int i = 0; i < params.size(); i++) ps.setObject(i + 1, params.get(i));
    try (ResultSet rs = ps.executeQuery()) {
        List<String> names = new ArrayList<>();
        while (rs.next()) names.add(rs.getString(1));
        return names;
    }
}
```
</details>

## Tóm tắt 30 giây

> SQL injection xảy ra khi ghép chuỗi dữ liệu người dùng vào SQL, khiến dữ liệu bị hiểu thành câu lệnh (ví dụ `admin' --` bỏ qua kiểm tra mật khẩu). `PreparedStatement` gửi câu SQL có dấu `?` đi phân tích trước và gửi giá trị riêng, nên giá trị luôn chỉ là dữ liệu. Nó còn giúp database dùng lại kế hoạch thực thi và xử lý kiểu dữ liệu đúng. Tên bảng, tên cột, `ORDER BY` không truyền bằng `?` được, nên phải kiểm tra bằng whitelist. JPA vẫn bị injection nếu ghép chuỗi vào query.

## Nguồn tham khảo

- [Jenkov: JDBC PreparedStatement](https://jenkov.com/tutorials/jdbc/preparedstatement.html)

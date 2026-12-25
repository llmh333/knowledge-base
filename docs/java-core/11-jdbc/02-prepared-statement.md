---
title: "PreparedStatement và SQL injection"
sidebar_label: PreparedStatement
description: SQL injection hoạt động thế nào, PreparedStatement chống injection ra sao, lợi ích về hiệu năng, những thứ không truyền tham số được như tên cột và ORDER BY, LIKE, IN, lấy id tự sinh, injection trong JPA.
tags: [jdbc, database, security, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

## Tóm tắt 30 giây

> SQL injection xảy ra khi ghép chuỗi dữ liệu người dùng vào SQL, khiến dữ liệu bị hiểu thành câu lệnh (ví dụ `admin' --` bỏ qua kiểm tra mật khẩu). `PreparedStatement` gửi câu SQL có dấu `?` đi phân tích trước và gửi giá trị riêng, nên giá trị luôn chỉ là dữ liệu. Nó còn giúp database dùng lại kế hoạch thực thi và xử lý kiểu dữ liệu đúng. Tên bảng, tên cột, `ORDER BY` không truyền bằng `?` được, nên phải kiểm tra bằng whitelist. JPA vẫn bị injection nếu ghép chuỗi vào query.

## Nguồn tham khảo

- [Jenkov: JDBC PreparedStatement](https://jenkov.com/tutorials/jdbc/preparedstatement.html)

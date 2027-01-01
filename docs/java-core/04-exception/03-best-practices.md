---
title: Xử lý exception trong dự án thực tế
sidebar_label: Xử lý exception thực tế
description: Wrapping giữ cause, bổ sung ngữ cảnh, validate sớm, ném exception hay trả về lỗi, log ở đâu, global exception handler, những anti-pattern cần tránh.
tags: [exception]
---

## Câu hỏi tự hỏi

- Bạn xử lý exception trong dự án Spring như thế nào?
- Exception nên được log ở đâu? Có nên log rồi ném lại không?
- Khi nào nên ném exception, khi nào nên trả về kết quả lỗi?
- Những cách xử lý exception nào là sai?

## 1. Wrapping: đổi exception nhưng luôn giữ `cause`

Tầng dưới ném exception mang **chi tiết kỹ thuật** (`SQLException`, `IOException`). Tầng trên không nên phụ thuộc vào những chi tiết đó, nên ta **bọc** nó vào một exception có ý nghĩa ở tầng hiện tại.

```java
try {
    return jdbc.query(...);
} catch (SQLException e) {
    throw new DataAccessFailedException("Không đọc được đơn hàng " + orderId, e); // ✅ truyền e làm cause
}
```

:::caution[Bẫy: làm mất cause]
```java
catch (SQLException e) {
    throw new DataAccessFailedException("Lỗi database");  // ❌ mất toàn bộ stack trace gốc
}
```
Khi lỗi xảy ra trên production, log chỉ có dòng "Lỗi database" mà không biết câu SQL nào, vì sao lỗi. Luôn truyền exception gốc vào constructor (`super(message, cause)`).
:::

## 2. Bổ sung ngữ cảnh cho exception

Exception ở tầng thấp thường không biết **đang làm việc gì cho ai**. Mỗi tầng phía trên có thể thêm thông tin nó biết: id đơn hàng, id người dùng, bước nghiệp vụ đang chạy. Kết hợp với **mã lỗi duy nhất** (error code), người đọc log hoặc người hỗ trợ khách hàng tìm ra nguyên nhân nhanh hơn rất nhiều.

Message tốt trả lời được: **đang làm gì, với dữ liệu nào, vì sao thất bại**.

```
❌ "Error"
❌ "Invalid input"
✅ "Không thể tạo đơn hàng cho user 42: sản phẩm SKU-981 chỉ còn 2, yêu cầu 5"
```

## 3. Validate sớm và validate toàn bộ trước khi thay đổi trạng thái

Kiểm tra **toàn bộ** dữ liệu đầu vào **trước khi** thay đổi bất cứ thứ gì (database, file, gọi API ngoài). Nếu không, hệ thống có thể bị bỏ lại ở trạng thái "làm dở".

```
❌ validate user → INSERT user → validate address (sai!) → lỗi
   Người dùng sửa địa chỉ rồi đăng ký lại → "Tài khoản đã tồn tại"

✅ validate user → validate address → INSERT user → INSERT address
```

Trong Spring, phần lớn việc này được làm bằng Bean Validation (`@Valid`, `@NotBlank`...) ở tầng controller, kết hợp với `@Transactional` để rollback nếu có lỗi giữa chừng.

## 4. Ném exception hay trả về kết quả lỗi?

Câu hỏi cần đặt ra: **code phát hiện lỗi có tự xử lý được với người dùng không?**

- **Lỗi nhập liệu của người dùng** (ở tầng tiếp nhận request): gom **tất cả** lỗi lại và trả về một lần, để người dùng sửa hết trong một lần thay vì sửa, gửi, lại sửa từng lỗi một.
- **Tầng bên dưới** (service, repository): không biết ai đang gọi mình và không tương tác được với người dùng, nên **ném exception**.
- **Không dùng exception cho luồng xử lý bình thường.** Tạo exception tốn chi phí vì phải chụp lại stack trace. "Không tìm thấy" là tình huống bình thường thì trả về `Optional`.

```java
Optional<User> findByEmail(String email);   // không tìm thấy là chuyện bình thường
User getById(long id);                      // gọi với id phải tồn tại, không thấy thì ném NotFoundException
```

## 5. Log ở đâu: log một lần, ở tầng trên cùng

**Log ở tầng trên cùng**, nơi có đủ ngữ cảnh, còn các tầng dưới chỉ bổ sung ngữ cảnh cho exception rồi ném lên.

:::caution[Anti-pattern: log rồi ném lại]
```java
catch (SQLException e) {
    log.error("Lỗi khi lưu đơn hàng", e);
    throw new DataAccessFailedException("...", e);
}
```
Exception này sẽ được log thêm một lần ở tầng trên, có khi thêm lần nữa ở tầng trên nữa. Một lỗi tạo ra 3 stack trace giống nhau trong log, gây nhiễu và tốn chỗ. **Chọn một trong hai: xử lý (và log), hoặc ném lên. Không làm cả hai.**
:::

## 6. Xử lý tập trung: global exception handler

Thay vì `try-catch` ở mọi controller, Spring cho phép xử lý tập trung bằng `@RestControllerAdvice`. Cách xử lý lỗi được tách hẳn khỏi code nghiệp vụ.

```java
@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(NotFoundException.class)
    ResponseEntity<ErrorResponse> handleNotFound(NotFoundException e) {
        return ResponseEntity.status(404).body(new ErrorResponse(e.getErrorCode(), e.getMessage()));
    }

    @ExceptionHandler(Exception.class)                // lưới an toàn cuối cùng
    ResponseEntity<ErrorResponse> handleUnexpected(Exception e) {
        log.error("Lỗi không mong đợi", e);           // log MỘT lần duy nhất, ở đây
        return ResponseEntity.status(500).body(new ErrorResponse("INTERNAL", "Có lỗi xảy ra"));
    }
}
```

Lưu ý: không trả stack trace hay message kỹ thuật của lỗi 500 cho client, vì có thể làm lộ thông tin hệ thống.

## Ví dụ tổng hợp

Đoạn code dưới đây gói các nguyên tắc trên vào một luồng nhỏ: repository ném lỗi kỹ thuật, service bọc lại kèm ngữ cảnh và mã lỗi, validate toàn bộ trước khi ghi, và một "global handler" duy nhất log và đổi lỗi thành response.

```java title="ExceptionPracticeDemo.java"
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

public class ExceptionPracticeDemo {

    // Exception gốc của ứng dụng: unchecked, có mã lỗi
    static class AppException extends RuntimeException {
        final String code;
        AppException(String code, String message, Throwable cause) { super(message, cause); this.code = code; }
    }
    static class ValidationException extends AppException {
        final List<String> errors;
        ValidationException(List<String> errors) { super("VALIDATION", "Dữ liệu không hợp lệ", null); this.errors = errors; }
    }

    // Tầng thấp: ném lỗi kỹ thuật
    static class OrderRepository {
        void save(String product, int qty) throws SQLException {
            throw new SQLException("Deadlock found when trying to get lock");
        }
    }

    // Tầng nghiệp vụ: validate toàn bộ trước, rồi bọc lỗi kỹ thuật kèm ngữ cảnh
    static class OrderService {
        private final OrderRepository repo = new OrderRepository();

        void createOrder(long userId, String product, int qty) {
            List<String> errors = new ArrayList<>();
            if (product == null || product.isBlank()) errors.add("product: không được để trống");
            if (qty <= 0) errors.add("qty: phải lớn hơn 0");
            if (!errors.isEmpty()) throw new ValidationException(errors);   // chưa ghi gì cả

            try {
                repo.save(product, qty);
            } catch (SQLException e) {
                throw new AppException("ORDER_SAVE_FAILED",
                        "Không lưu được đơn hàng của user " + userId + " cho sản phẩm " + product, e);
            }
        }
    }

    // Tầng trên cùng: nơi DUY NHẤT log và đổi exception thành response
    static String handle(Runnable action) {
        try {
            action.run();
            return "200 OK";
        } catch (ValidationException e) {
            return "400 " + e.errors;                       // lỗi người dùng: trả hết lỗi một lần, không cần log
        } catch (AppException e) {
            System.out.println("[LOG ERROR] " + e.code + ": " + e.getMessage()
                    + " | cause: " + e.getCause().getMessage());
            return "500 " + e.code;                         // không lộ chi tiết kỹ thuật cho client
        }
    }

    public static void main(String[] args) {
        OrderService service = new OrderService();
        System.out.println(handle(() -> service.createOrder(42, "", 0)));
        System.out.println(handle(() -> service.createOrder(42, "SKU-981", 5)));
    }
}
```

## Các anti-pattern cần tránh

| Anti-pattern | Vì sao sai | Làm thế nào |
|---|---|---|
| `catch (Exception e) {}` (nuốt lỗi) | Lỗi biến mất, chương trình chạy tiếp với dữ liệu sai | Xử lý thật, hoặc để exception lan lên |
| `e.printStackTrace()` | In ra console, không vào hệ thống log | Dùng logger: `log.error("...", e)` |
| Ném exception mới mà không truyền `cause` | Mất nguyên nhân gốc | `new XxxException(msg, e)` |
| Log rồi ném lại | Một lỗi bị log nhiều lần | Hoặc xử lý, hoặc ném lên |
| `throws Exception` / `catch (Exception e)` tràn lan | Không biết cụ thể lỗi gì, bắt nhầm cả lỗi lập trình | Dùng exception cụ thể |
| Dùng exception để điều khiển luồng | Chậm, khó đọc | `Optional`, kiểm tra điều kiện trước |
| `return` hoặc `throw` trong `finally` | Che mất exception gốc | Chỉ dọn dẹp trong `finally`, hoặc dùng try-with-resources |

## Tự kiểm tra

<details>
<summary>Service gọi API thanh toán bị timeout. Nên làm gì với exception?</summary>

Tùy nghiệp vụ: có thể thử lại vài lần (retry với backoff) nếu thao tác an toàn khi lặp lại (idempotent). Nếu vẫn lỗi thì bọc vào exception của ứng dụng (ví dụ `ExternalServiceException`) kèm ngữ cảnh (mã đơn hàng, cổng thanh toán) và exception gốc làm cause, rồi ném lên để global handler log và trả lỗi phù hợp. Không nuốt lỗi và không coi như thanh toán đã thành công.
</details>

<details>
<summary>Tại sao lỗi validation thường không cần log mức ERROR?</summary>

Vì đó là tình huống bình thường do người dùng nhập sai, hệ thống vẫn hoạt động đúng. Log ERROR nên dành cho lỗi cần người vận hành chú ý. Quá nhiều log ERROR "giả" sẽ làm chìm mất lỗi thật.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="CausePredict.java"
public class CausePredict {
    static void repo() { throw new IllegalStateException("hết kết nối"); }
    static void service() {
        try {
            repo();
        } catch (IllegalStateException e) {
            throw new RuntimeException("không lưu được đơn", e);
        }
    }
    static void controller() {
        try {
            service();
        } catch (RuntimeException e) {
            throw new RuntimeException(e);
        }
    }

    public static void main(String[] args) {
        try {
            controller();
        } catch (RuntimeException e) {
            int depth = 0;
            for (Throwable t = e; t != null; t = t.getCause()) {
                System.out.println(depth++ + ": " + t.getMessage());
            }
            StackTraceElement top = e.getStackTrace()[0];
            System.out.println("tạo ở method " + top.getMethodName());
        }
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
0: java.lang.RuntimeException: không lưu được đơn
1: không lưu được đơn
2: hết kết nối
tạo ở method controller
```

- `new RuntimeException(e)` không có message riêng nên lấy `cause.toString()`, gồm cả tên class. Lớp bọc này không thêm thông tin gì, chỉ làm log dài ra.
- Nguyên nhân gốc luôn nằm **cuối** chuỗi `cause`. Khi đọc stack trace, tìm dòng `Caused by` cuối cùng trước.
- Stack trace được chụp lúc **tạo** exception, nên dòng đầu là `controller`, không phải `repo`.
</details>

### 2. Sửa lỗi

Một lỗi bị ghi log hai lần, và log không cho biết nguyên nhân gốc. Sửa để chỉ log một lần, có cả nguyên nhân.

```java title="DoubleLog.java"
public class DoubleLog {
    static class AppException extends RuntimeException {
        AppException(String message, Throwable cause) { super(message, cause); }
    }
    static void log(String m) { System.out.println("[ERROR] " + m); }

    static void query() { throw new IllegalStateException("Connection refused"); }

    static void saveOrder(String id) {
        try {
            query();
        } catch (IllegalStateException e) {
            log("Lỗi database");
            throw new AppException("Lỗi database", null);
        }
    }

    public static void main(String[] args) {
        try {
            saveOrder("DH7");
        } catch (AppException e) {
            Throwable c = e.getCause();
            log(e.getMessage() + " | nguyên nhân: " + (c == null ? "không rõ" : c.getMessage()));
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Tầng dưới chỉ nên làm **một** trong hai việc: xử lý, hoặc thêm ngữ cảnh rồi ném tiếp. Vừa log vừa ném thì mỗi tầng ghi một lần. Message cũng cần mã đơn hàng, vì "Lỗi database" không giúp tìm ra đơn nào.

```java
throw new AppException("Không lưu được đơn " + id, e);
```
</details>

### 3. Tự viết

Viết `Errors` gom lỗi của cả form: người dùng thấy mọi lỗi trong một lần gửi, không phải sửa từng cái.

```java title="FormErrors.java"
import java.util.LinkedHashMap;
import java.util.Map;

public class FormErrors {
    static class InvalidFormException extends RuntimeException {
        final Map<String, String> errors;
        InvalidFormException(Map<String, String> errors) {
            super(errors.size() + " lỗi");
            this.errors = Map.copyOf(errors);
        }
    }

    static class Errors {
        private final Map<String, String> found = new LinkedHashMap<>();

        /** Ghi lỗi nếu điều kiện sai. Mỗi field chỉ giữ lỗi đầu tiên. */
        Errors require(boolean ok, String field, String message) { return this; }    // TODO
        /** Ném InvalidFormException nếu có lỗi. */
        void throwIfAny() { }                                                        // TODO
    }

    static Map<String, String> register(String name, String password, int age) {
        try {
            new Errors()
                    .require(!name.isBlank(), "name", "bắt buộc")
                    .require(password.length() >= 8, "password", "ít nhất 8 ký tự")
                    .require(password.matches(".*\\d.*"), "password", "cần có chữ số")
                    .require(age >= 18, "age", "phải đủ 18 tuổi")
                    .throwIfAny();
            return Map.of();
        } catch (InvalidFormException e) {
            return e.errors;
        }
    }

    public static void main(String[] args) {
        check("hợp lệ", Map.of(), register("An", "matkhau1", 20));
        check("mọi lỗi cùng lúc",
                Map.of("name", "bắt buộc", "password", "ít nhất 8 ký tự", "age", "phải đủ 18 tuổi"),
                register("", "abc", 10));
        check("một lỗi", Map.of("password", "cần có chữ số"), register("An", "matkhaudai", 20));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `putIfAbsent` giữ lại lỗi đầu tiên của mỗi field.
- `require` trả về `this` để nối được nhiều điều kiện.
</details>

<details>
<summary>Lời giải</summary>

Ném một lần ở cuối, khi đã biết đủ lỗi. Đây cũng là cách Bean Validation trong Spring trả về danh sách lỗi.

```java
/** Ghi lỗi nếu điều kiện sai. Mỗi field chỉ giữ lỗi đầu tiên. */
Errors require(boolean ok, String field, String message) {
    if (!ok) found.putIfAbsent(field, message);
    return this;
}
/** Ném InvalidFormException nếu có lỗi. */
void throwIfAny() {
    if (!found.isEmpty()) throw new InvalidFormException(found);
}
```
</details>

## Tóm tắt 30 giây

> Bọc exception kỹ thuật thành exception của ứng dụng nhưng luôn giữ cause, và thêm ngữ cảnh cùng mã lỗi ở mỗi tầng. Validate toàn bộ đầu vào trước khi thay đổi trạng thái. Lỗi nhập liệu thì gom lại trả về một lần, tầng dưới thì ném exception, còn tình huống "không tìm thấy" bình thường thì dùng `Optional`. Log một lần ở tầng trên cùng, không log rồi ném lại. Trong Spring, xử lý tập trung bằng `@RestControllerAdvice`.

## Nguồn tham khảo

- [Jenkov: Exception Wrapping](https://jenkov.com/tutorials/java-exception-handling/exception-wrapping.html)
- [Jenkov: Exception Enrichment in Java](https://jenkov.com/tutorials/java-exception-handling/exception-enrichment.html)
- [Jenkov: Validation - Throw Exceptions Early](https://jenkov.com/tutorials/java-exception-handling/validation-throw-exceptions-early.html)
- [Jenkov: Validation - Throw Exception or Return False?](https://jenkov.com/tutorials/java-exception-handling/validation-throw-exception-or-return-false.html)
- [Jenkov: Logging Exceptions: Where to Log Exceptions?](https://jenkov.com/tutorials/java-exception-handling/logging-where-to-log-exceptions.html)
- [Jenkov: Pluggable Exception Handlers](https://jenkov.com/tutorials/java-exception-handling/pluggable-exception-handlers.html)
- [Jenkov: Fail Safe Exception Handling](https://jenkov.com/tutorials/java-exception-handling/fail-safe-exception-handling.html)

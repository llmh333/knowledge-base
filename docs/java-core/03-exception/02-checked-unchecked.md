---
title: Checked vs unchecked exception
sidebar_label: Checked vs unchecked
description: Cây phân cấp Throwable, Error, checked và unchecked exception, cuộc tranh luận checked exception, thiết kế hệ thống exception riêng, @Transactional rollback.
tags: [exception, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Checked và unchecked exception khác nhau thế nào? Cho ví dụ mỗi loại.
- `Error` khác `Exception` thế nào? Có nên `catch (Throwable t)` không?
- Khi tự định nghĩa exception, nên kế thừa `Exception` hay `RuntimeException`?
- Mặc định `@Transactional` rollback với loại exception nào?

## Cây phân cấp `Throwable`

```mermaid
flowchart TB
  T[Throwable] --> E[Error<br/>lỗi nghiêm trọng của JVM]
  T --> X[Exception]
  X --> C["Checked exception<br/>IOException, SQLException,<br/>InterruptedException..."]
  X --> R["RuntimeException<br/>(unchecked)"]
  R --> R1["NullPointerException<br/>IllegalArgumentException<br/>IllegalStateException<br/>IndexOutOfBoundsException..."]
  E --> E1["OutOfMemoryError<br/>StackOverflowError<br/>NoClassDefFoundError"]
```

| Loại | Kế thừa từ | Trình biên dịch có bắt xử lý không | Ý nghĩa |
|---|---|---|---|
| **Checked** | `Exception` (nhưng không phải `RuntimeException`) | **Có**: phải `catch` hoặc khai báo `throws` | Lỗi từ môi trường bên ngoài mà chương trình đúng vẫn có thể gặp: mất mạng, thiếu file, database chết |
| **Unchecked** | `RuntimeException` | Không | Thường là **lỗi lập trình**: truyền `null`, sai chỉ số, sai trạng thái |
| **Error** | `Error` | Không | JVM gặp sự cố nghiêm trọng, ứng dụng gần như không thể tự phục hồi |

:::caution[Không bắt Error và Throwable]
`catch (Throwable t)` hay `catch (Error e)` sẽ bắt luôn cả `OutOfMemoryError` và `StackOverflowError`. Khi đó JVM đang ở trạng thái không ổn định, cố chạy tiếp chỉ làm mọi thứ tệ hơn. Chỉ bắt `Throwable` ở ranh giới ngoài cùng (ví dụ thread pool) để **ghi log rồi để nó chết**, không bao giờ để "nuốt" lỗi.
:::

## Checked exception: trình biên dịch ép bạn xử lý

```java title="CheckedUncheckedDemo.java"
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;

public class CheckedUncheckedDemo {
    // Checked: bắt buộc khai báo throws, và bên gọi bắt buộc xử lý
    static String readConfig(String path) throws IOException {
        if (path.isBlank()) throw new IOException("Không tìm thấy file cấu hình");
        return "port=8080";
    }

    // Unchecked: không cần khai báo gì
    static int parsePort(String value) {
        if (value == null) throw new IllegalArgumentException("value không được null");
        return Integer.parseInt(value);   // có thể ném NumberFormatException (unchecked)
    }

    public static void main(String[] args) {
        try {
            System.out.println(readConfig(""));
        } catch (IOException e) {
            System.out.println("Checked: " + e.getMessage());
        }

        try {
            parsePort("abc");
        } catch (NumberFormatException e) {
            System.out.println("Unchecked: " + e.getMessage());
        }

        // Checked exception không đi qua được lambda của Stream: phải bọc lại
        List<String> paths = List.of("app.conf", "");
        try {
            paths.forEach(p -> {
                try {
                    readConfig(p);
                } catch (IOException e) {
                    throw new UncheckedIOException(e); // bọc thành unchecked, giữ nguyên cause
                }
            });
        } catch (UncheckedIOException e) {
            System.out.println("Bọc lại: " + e.getCause().getMessage());
        }
    }
}
```

## Cuộc tranh luận: có nên dùng checked exception?

Java là ngôn ngữ phổ biến duy nhất có checked exception. Các ngôn ngữ sau này (C#, Kotlin, Scala) đều bỏ nó đi.

**Ủng hộ checked exception:**
- Trình biên dịch nhắc bạn không quên xử lý các lỗi có thể xảy ra.
- Chữ ký method nói rõ method có thể thất bại thế nào.

**Phản đối:**
- Phần lớn code ở giữa **không xử lý được** lỗi đó, mà chỉ bắt rồi ném lại hoặc thêm `throws`. Kết quả là `throws` lan khắp nơi hoặc các khối `catch` rỗng.
- Thêm một checked exception vào method sẽ buộc mọi nơi gọi phải sửa theo.
- Không dùng được tự nhiên với lambda và Stream (như ví dụ trên).
- Làm lộ chi tiết cài đặt: service khai báo `throws SQLException` nghĩa là ai cũng biết bên dưới dùng JDBC.

Jenkov kể rằng ông từng ủng hộ checked exception, nhưng sau khi thử dùng unchecked exception trong một dự án lớn, code dễ đọc hơn hẳn và lỗi được xử lý tập trung ở vài nơi. Joshua Bloch trong *Effective Java* cũng khuyên **tránh dùng checked exception khi không cần thiết**.

:::tip[Xu hướng thực tế]
Hệ sinh thái Spring gần như hoàn toàn dùng **unchecked exception**. Ví dụ Spring tự đổi `SQLException` (checked) thành các lớp con của `DataAccessException` (unchecked) như `DuplicateKeyException`. Khi tự định nghĩa exception cho ứng dụng, **mặc định kế thừa `RuntimeException`**.

Chỉ dùng checked exception khi bên gọi **thật sự có thể và nên** xử lý lỗi đó ngay lập tức, và đó là một phần của luồng nghiệp vụ bình thường.
:::

## Thiết kế hệ thống exception cho ứng dụng

Tạo một exception gốc cho ứng dụng, rồi các exception con theo **loại lỗi** (thường tương ứng với cách phản hồi cho client):

```java
public abstract class AppException extends RuntimeException {
    private final String errorCode;
    protected AppException(String errorCode, String message, Throwable cause) {
        super(message, cause);
        this.errorCode = errorCode;
    }
    public String getErrorCode() { return errorCode; }
}

public class NotFoundException extends AppException { ... }        // → HTTP 404
public class BusinessRuleException extends AppException { ... }    // → HTTP 422 / 400
public class ExternalServiceException extends AppException { ... } // → HTTP 502
```

Lợi ích:
- Ai cần xử lý riêng từng loại thì bắt lớp con. Ai chỉ cần bắt "mọi lỗi của ứng dụng" thì bắt `AppException`.
- Một **global exception handler** (`@RestControllerAdvice` trong Spring) đổi từng loại thành HTTP status và response lỗi thống nhất.
- Không tạo một class exception riêng cho từng tình huống nhỏ: dùng `errorCode` để phân biệt.

## Bẫy quan trọng nhất: `@Transactional` rollback

:::caution[Bẫy phỏng vấn]
Mặc định Spring `@Transactional` **chỉ rollback với unchecked exception** (`RuntimeException` và `Error`). Nếu method ném một **checked exception**, transaction vẫn được **commit**!

```java
@Transactional
public void transfer(...) throws InsufficientBalanceException { // checked
    debit(from, amount);
    if (...) throw new InsufficientBalanceException();  // debit vẫn được COMMIT!
}
```

Cách sửa: cho exception kế thừa `RuntimeException`, hoặc khai báo `@Transactional(rollbackFor = Exception.class)`. Lý do Spring chọn mặc định này: theo quan niệm ban đầu của Java, checked exception là tình huống nghiệp vụ "có thể dự đoán", không nhất thiết là lỗi.
:::

### Quy tắc `throws` khi override

Method override **không được khai báo thêm** checked exception mới hoặc rộng hơn so với method của lớp cha. Được phép khai báo ít hơn, hẹp hơn, hoặc thêm unchecked exception tùy ý. Lý do: code đang gọi qua kiểu lớp cha chỉ chuẩn bị xử lý những exception mà lớp cha khai báo.

## Tự kiểm tra

<details>
<summary>NullPointerException, IOException, OutOfMemoryError, NumberFormatException, InterruptedException: cái nào checked?</summary>

`IOException` và `InterruptedException` là checked. `NullPointerException` và `NumberFormatException` là unchecked (`RuntimeException`). `OutOfMemoryError` là `Error`.
</details>

<details>
<summary>Một method khai báo throws Exception. Có vấn đề gì?</summary>

Bên gọi buộc phải bắt `Exception`, tức là bắt luôn mọi `RuntimeException`, và không biết cụ thể method có thể gặp lỗi gì. Khai báo exception cụ thể nhất có thể, hoặc dùng unchecked exception.
</details>

<details>
<summary>Khi bắt InterruptedException, nên làm gì?</summary>

Không được nuốt nó. Hoặc để nó lan lên, hoặc khôi phục cờ ngắt bằng `Thread.currentThread().interrupt()` trước khi xử lý tiếp, để code ở tầng trên biết thread đã bị yêu cầu dừng. Chi tiết ở giai đoạn Concurrency.
</details>

## Tóm tắt 30 giây

> Mọi exception kế thừa `Throwable`, chia thành `Error` (lỗi nghiêm trọng của JVM, không bắt) và `Exception`. Checked exception (kế thừa `Exception` nhưng không phải `RuntimeException`) bị trình biên dịch bắt phải xử lý. Unchecked (`RuntimeException`) thì không, và thường là lỗi lập trình. Xu hướng hiện nay, đặc biệt với Spring, là dùng unchecked exception và xử lý tập trung. Cẩn thận: `@Transactional` mặc định chỉ rollback với unchecked exception.

## Nguồn tham khảo

- [Jenkov: Exception Hierarchies](https://jenkov.com/tutorials/java-exception-handling/exception-hierarchies.html)
- [Jenkov: Checked or Unchecked Exceptions?](https://jenkov.com/tutorials/java-exception-handling/checked-or-unchecked-exceptions.html)

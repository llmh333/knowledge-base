---
title: equals() và hashCode()
description: Hợp đồng của equals và hashCode, vì sao phải override cả hai, cách viết đúng, getClass hay instanceof, bẫy với JPA entity.
tags: [collections, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Tại sao override `equals()` thì phải override `hashCode()`?
- Hai object có `hashCode` bằng nhau thì có `equals` không? Ngược lại thì sao?
- Viết `equals` đúng như thế nào?
- Mặc định `equals` và `hashCode` của `Object` hoạt động thế nào?

## Mặc định của `Object`

- `equals` mặc định so sánh bằng `==`, tức là chỉ đúng khi **cùng một object**.
- `hashCode` mặc định trả về một số do JVM sinh ra cho từng object (không phải địa chỉ bộ nhớ như nhiều người lầm tưởng), nên hai object khác nhau thường có hash khác nhau.

Với các object mang ý nghĩa **giá trị** (`Money`, `Email`, `Point`...), ta muốn hai object có cùng nội dung được coi là bằng nhau, nên phải override.

## Hợp đồng của `equals`

1. **Phản xạ**: `x.equals(x)` luôn là `true`.
2. **Đối xứng**: `x.equals(y)` thì `y.equals(x)`.
3. **Bắc cầu**: `x.equals(y)` và `y.equals(z)` thì `x.equals(z)`.
4. **Nhất quán**: gọi nhiều lần cho cùng kết quả, nếu các object không bị sửa.
5. `x.equals(null)` luôn là `false`.

## Hợp đồng của `hashCode`

1. Hai object **`equals` nhau thì bắt buộc có `hashCode` bằng nhau.**
2. Hai object có `hashCode` bằng nhau thì **không nhất thiết** `equals` nhau (đó là collision, hoàn toàn được phép).
3. Gọi nhiều lần trên cùng object không bị sửa thì trả về cùng giá trị.

## Vì sao phải override cả hai?

`HashMap` và `HashSet` tìm phần tử theo hai bước: dùng `hashCode` để chọn **bucket**, rồi dùng `equals` để so sánh **trong bucket đó**. Nếu chỉ override `equals`, hai object "bằng nhau" có hash khác nhau, rơi vào hai bucket khác nhau, nên `equals` **không bao giờ được gọi**.

```java title="EqualsHashCodeDemo.java"
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class EqualsHashCodeDemo {
    // Chỉ override equals, quên hashCode
    static class BadEmail {
        final String value;
        BadEmail(String value) { this.value = value; }
        @Override public boolean equals(Object o) {
            return o instanceof BadEmail other && value.equals(other.value);
        }
    }

    // Override đúng cả hai
    static final class Email {
        private final String value;
        Email(String value) { this.value = value.toLowerCase(); }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;                     // cùng object: nhanh
            if (!(o instanceof Email other)) return false;  // khác kiểu hoặc null
            return value.equals(other.value);               // so sánh các field quan trọng
        }

        @Override
        public int hashCode() {
            return Objects.hash(value);                     // dùng ĐÚNG các field đã dùng trong equals
        }
    }

    record EmailRecord(String value) {}                     // record tự sinh cả hai, đúng chuẩn

    public static void main(String[] args) {
        Set<BadEmail> bad = new HashSet<>();
        bad.add(new BadEmail("an@x.com"));
        bad.add(new BadEmail("an@x.com"));
        System.out.println("BadEmail: " + bad.size());      // 2: bị trùng!

        Set<Email> good = new HashSet<>();
        good.add(new Email("an@x.com"));
        good.add(new Email("AN@x.com"));
        System.out.println("Email: " + good.size());        // 1

        Set<EmailRecord> rec = new HashSet<>();
        rec.add(new EmailRecord("an@x.com"));
        rec.add(new EmailRecord("an@x.com"));
        System.out.println("Record: " + rec.size());        // 1
    }
}
```

## `instanceof` hay `getClass()`?

```java
if (!(o instanceof Email other)) return false;          // cho phép lớp con bằng lớp cha
if (o == null || getClass() != o.getClass()) return false; // bắt buộc cùng class chính xác
```

- `instanceof` có thể **phá vỡ tính đối xứng** nếu lớp con override `equals` và thêm field mới: `parent.equals(child)` ra `true`, nhưng `child.equals(parent)` ra `false`.
- Cách an toàn: dùng `instanceof` và khai báo class là **`final`** (như `Email` ở trên), hoặc dùng `getClass()`.

:::caution[Bẫy: JPA entity]
- Với entity, Hibernate có thể trả về **proxy** (một lớp con được sinh ra lúc chạy) thay cho object thật. Khi đó `getClass()` khác nhau dù cùng một bản ghi, nên `equals` dùng `getClass()` sẽ sai.
- So sánh theo `id` được sinh tự động cũng có vấn đề: trước khi `save`, `id` là `null`. Một entity mới được thêm vào `HashSet`, rồi sau khi lưu thì `id` (và `hashCode`) thay đổi, khiến entity bị "lạc" trong set.
- Cách thường dùng: so sánh theo business key bất biến (ví dụ `email`, mã sản phẩm), hoặc so sánh theo `id` nhưng cho `hashCode` trả về một hằng số theo class (`getClass().hashCode()`).
:::

## Viết equals/hashCode: cách nào?

1. **Dùng `record`** nếu được: trình biên dịch tự sinh đúng chuẩn.
2. Để IDE sinh code (IntelliJ: Generate → equals() and hashCode()), hoặc dùng Lombok `@EqualsAndHashCode`.
3. Tự viết thì dùng `Objects.equals(a, b)` (an toàn với `null`) và `Objects.hash(...)`.

## Tự kiểm tra

<details>
<summary>hashCode() luôn trả về 1 có vi phạm hợp đồng không?</summary>

Không vi phạm: object `equals` nhau vẫn có hash bằng nhau. Nhưng mọi phần tử rơi vào cùng một bucket, nên `HashMap` thoái hóa thành danh sách hoặc cây và chậm hẳn đi. Hợp lệ nhưng rất tệ về hiệu năng.
</details>

<details>
<summary>Dùng một field có thể thay đổi để tính hashCode thì có vấn đề gì?</summary>

Nếu field đó bị sửa khi object đang nằm trong `HashSet` hoặc làm key của `HashMap`, hash thay đổi và object bị "lạc" ở bucket cũ: không tìm thấy, không xóa được. Nên tính `hashCode` từ các field không đổi.
</details>

## Tóm tắt 30 giây

> Mặc định `equals` so sánh bằng `==`. Override `equals` để so sánh theo nội dung thì bắt buộc override `hashCode`, vì `HashMap`/`HashSet` dùng `hashCode` để chọn bucket trước rồi mới gọi `equals`. Hợp đồng: `equals` nhau thì `hashCode` phải bằng nhau, còn hash bằng nhau thì chưa chắc `equals`. Dùng cùng một tập field cho cả hai method, ưu tiên field bất biến, và dùng `record` khi có thể.

## Nguồn tham khảo

- [Jenkov: Java hashCode() and equals()](https://jenkov.com/tutorials/java-collections/hashcode-equals.html)

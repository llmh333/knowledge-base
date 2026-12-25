---
title: Annotation
description: Annotation là metadata, @Retention và @Target, tự viết annotation và đọc nó bằng reflection, cách Spring dùng annotation.
tags: [java-core, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Annotation là gì? Bản thân annotation có "làm" gì không?
- `@Retention` có những giá trị nào? `@Target` dùng để làm gì?
- `@Override` có tác dụng gì nếu code vẫn chạy được khi không có nó?
- Spring dùng annotation như thế nào (`@Component`, `@Transactional`...)?

## Bản chất: annotation chỉ là metadata

Annotation là **thông tin gắn kèm** vào class, method, field, tham số... Bản thân annotation **không làm gì cả**. Nó chỉ có tác dụng khi có **ai đó đọc nó và hành động** theo nó:

| Ai đọc | Lúc nào | Ví dụ |
|---|---|---|
| Trình biên dịch | Lúc biên dịch | `@Override`, `@SuppressWarnings`, `@FunctionalInterface` |
| Annotation processor | Lúc biên dịch, có thể sinh thêm code | Lombok (`@Getter`), MapStruct |
| Code của framework (qua reflection) | Lúc chạy | Spring (`@Component`, `@Transactional`), JPA (`@Entity`), JUnit (`@Test`) |

## Annotation có sẵn hay dùng

- **`@Override`**: yêu cầu trình biên dịch kiểm tra method này thật sự override một method của lớp cha hoặc interface. Viết sai tên hoặc sai tham số sẽ bị báo lỗi ngay, thay vì vô tình tạo ra một method mới.
- **`@Deprecated`**: đánh dấu API không nên dùng nữa. Trình biên dịch cảnh báo khi có code gọi tới.
- **`@SuppressWarnings("unchecked")`**: tắt một loại cảnh báo cụ thể.
- **`@FunctionalInterface`**: bắt trình biên dịch kiểm tra interface chỉ có đúng một method trừu tượng.

## Meta-annotation: annotation dành cho annotation

**`@Retention`** quyết định annotation được giữ lại tới khi nào:

| Giá trị | Có trong file `.class` | Đọc được bằng reflection lúc chạy | Ví dụ |
|---|---|---|---|
| `SOURCE` | Không | Không | `@Override`, annotation của Lombok |
| `CLASS` (mặc định) | Có | **Không** | Dùng cho các công cụ xử lý bytecode |
| `RUNTIME` | Có | **Có** | `@Component`, `@Entity`, `@Test` |

**`@Target`** giới hạn annotation được đặt ở đâu: `TYPE` (class, interface), `METHOD`, `FIELD`, `PARAMETER`, `CONSTRUCTOR`...

**`@Inherited`**: annotation đặt trên class cha thì lớp con cũng được coi là có annotation đó. Chỉ áp dụng cho annotation đặt trên class.

## Tự viết annotation và đọc bằng reflection

Ví dụ: tự làm một "mini validator" giống Bean Validation (`@NotBlank`, `@Size`).

```java title="AnnotationDemo.java"
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.List;

public class AnnotationDemo {

    @Retention(RetentionPolicy.RUNTIME)   // phải là RUNTIME thì reflection mới đọc được
    @Target(ElementType.FIELD)
    @interface MaxLength {
        int value();                       // element tên "value" thì có thể viết tắt @MaxLength(5)
        String message() default "quá dài"; // element có giá trị mặc định
    }

    static class User {
        @MaxLength(5)
        String username;
        @MaxLength(value = 10, message = "email không hợp lệ")
        String email;

        User(String username, String email) { this.username = username; this.email = email; }
    }

    // "Framework" của chúng ta: duyệt mọi field, field nào có annotation thì kiểm tra
    static List<String> validate(Object obj) throws IllegalAccessException {
        List<String> errors = new ArrayList<>();
        for (Field field : obj.getClass().getDeclaredFields()) {
            MaxLength rule = field.getAnnotation(MaxLength.class);
            if (rule == null) continue;
            field.setAccessible(true);
            Object value = field.get(obj);
            if (value instanceof String s && s.length() > rule.value()) {
                errors.add(field.getName() + ": " + rule.message());
            }
        }
        return errors;
    }

    public static void main(String[] args) throws Exception {
        System.out.println(validate(new User("an", "an@x.com")));               // []
        System.out.println(validate(new User("nguyenvanan", "an@example.com"))); // 2 lỗi
    }
}
```

Spring hoạt động theo đúng ý tưởng này nhưng ở quy mô lớn hơn. Khi khởi động, Spring quét các class, thấy `@Component` thì tạo bean. Thấy `@Transactional` thì bọc bean trong một **proxy** để mở và commit transaction quanh lời gọi method. Cơ chế proxy sẽ được giải thích ở giai đoạn Reflection.

:::caution[Bẫy phỏng vấn]
- **Tự viết annotation mà quên `@Retention(RUNTIME)`**: giá trị mặc định là `CLASS`, nên `getAnnotation(...)` luôn trả về `null` và "annotation không có tác dụng".
- **"Annotation làm cho method có transaction"**: sai bản chất. Annotation chỉ là đánh dấu. Proxy do Spring tạo ra mới là thứ mở transaction. Đây là lý do một method gọi một method `@Transactional` khác **trong cùng class** thì không có transaction: lời gọi nội bộ đi thẳng qua `this`, không đi qua proxy.
:::

## Tự kiểm tra

<details>
<summary>Nếu bỏ @Override thì code có chạy khác đi không?</summary>

Không, nếu method đó vẫn override đúng. `@Override` chỉ để trình biên dịch kiểm tra. Lợi ích là khi bạn gõ sai tên hoặc sai kiểu tham số, ví dụ `equals(User other)` thay vì `equals(Object other)`, trình biên dịch báo lỗi ngay thay vì âm thầm tạo ra một method overload.
</details>

<details>
<summary>Element của annotation được phép có những kiểu dữ liệu nào?</summary>

Kiểu nguyên thủy, `String`, `Class`, enum, annotation khác, và mảng của các kiểu trên. Không dùng được kiểu object bất kỳ, và giá trị phải là hằng số biết được lúc biên dịch.
</details>

## Tóm tắt 30 giây

> Annotation là metadata, bản thân nó không làm gì. Nó có tác dụng khi trình biên dịch, annotation processor hoặc framework đọc nó và hành động. `@Retention` quyết định annotation tồn tại tới lúc biên dịch, trong file class, hay tới lúc chạy. Muốn đọc bằng reflection thì phải là `RUNTIME`. `@Target` giới hạn chỗ đặt annotation. Spring đọc annotation qua reflection để tạo bean và proxy.

## Nguồn tham khảo

- [Jenkov: Java Annotations](https://jenkov.com/tutorials/java/annotations.html)

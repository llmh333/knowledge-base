---
title: Annotation
description: Annotation là metadata, @Retention và @Target, tự viết annotation và đọc nó bằng reflection, cách Spring dùng annotation.
tags: [java-core]
---

## Câu hỏi tự hỏi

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

Spring hoạt động theo đúng ý tưởng này nhưng ở quy mô lớn hơn. Khi khởi động, Spring quét các class, thấy `@Component` thì tạo bean. Thấy `@Transactional` thì bọc bean trong một **proxy** để mở và commit transaction quanh lời gọi method. Cơ chế proxy được giải thích ở bài [Dynamic proxy](../11-reflection/02-dynamic-proxy.md).

:::caution[Bẫy thường gặp]
- **Tự viết annotation mà quên `@Retention(RUNTIME)`**: giá trị mặc định là `CLASS`, nên `getAnnotation(...)` luôn trả về `null` và "annotation không có tác dụng".
- **"Annotation làm cho method có transaction"**: sai bản chất. Annotation chỉ là đánh dấu. Proxy do Spring tạo ra mới là thứ mở transaction (và vì thế có bẫy self-invocation, xem bài [Dynamic proxy](../11-reflection/02-dynamic-proxy.md)).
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

## Thực hành

### 1. Đoán kết quả



```java title="AnnotationPredict.java"
import java.lang.annotation.Inherited;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

public class AnnotationPredict {
    @Retention(RetentionPolicy.RUNTIME) @Inherited @interface Team { String value() default "core"; }
    @Retention(RetentionPolicy.RUNTIME) @interface Beta { }
    @interface Note { }          // không ghi @Retention

    @Team @Beta @Note static class Base { }
    static class Child extends Base { }

    public static void main(String[] args) {
        System.out.println(Base.class.getAnnotations().length);           // (1)
        System.out.println(Base.class.isAnnotationPresent(Note.class));   // (2)
        System.out.println(Base.class.getAnnotation(Team.class).value()); // (3)
        System.out.println(Child.class.isAnnotationPresent(Team.class));  // (4)
        System.out.println(Child.class.isAnnotationPresent(Beta.class));  // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
2
false
core
true
false
```

- (1), (2) `Note` có retention mặc định là `CLASS`, nên lúc chạy không đọc được. Chỉ còn `Team` và `Beta`.
- (3) Không truyền giá trị thì lấy giá trị `default`.
- (4) `@Inherited` làm lớp con nhận annotation của lớp cha. (5) `Beta` không có nên không được truyền xuống.
</details>

### 2. Sửa lỗi

Method `cleanup` có `@Test` nhưng trình chạy test bỏ qua nó. Sửa để cả hai method đều chạy.

```java title="MiniRunner.java"
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.Comparator;

public class MiniRunner {
    @Retention(RetentionPolicy.RUNTIME)
    @interface Test { boolean enabled() default true; }

    static class OrderTest {
        @Test public void createOrder() { System.out.println("createOrder chạy"); }
        @Test void cleanup() { System.out.println("cleanup chạy"); }
        @Test(enabled = false) public void slow() { System.out.println("không được chạy method này"); }
    }

    public static void main(String[] args) throws Exception {
        Object target = new OrderTest();
        Method[] methods = target.getClass().getMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        int count = 0;
        for (Method m : methods) {
            Test t = m.getAnnotation(Test.class);
            if (t == null || !t.enabled()) continue;
            m.invoke(target);
            count++;
        }
        System.out.println("Đã chạy " + count + " test (mong đợi 2)");
    }
}
```

<details>
<summary>Lời giải</summary>

`getMethods()` chỉ trả về method `public`. `cleanup` không ghi modifier nên bị bỏ qua âm thầm. `getDeclaredMethods()` trả về mọi method khai báo trong class. Nếu method là `private` và runner nằm ở class khác, cần gọi thêm `m.setAccessible(true)`.

```java
Method[] methods = target.getClass().getDeclaredMethods();
```
</details>

### 3. Tự viết

Viết annotation `@Mask` đánh dấu field nhạy cảm, và hàm `describe` in object với các field đó được thay bằng `***`.

```java title="MaskDemo.java"
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.Field;
import java.util.StringJoiner;

public class MaskDemo {
    @interface Mask { }    // TODO: thiếu gì để reflection đọc được?

    static class Account {
        String username = "an";
        @Mask String password = "123456";
        @Mask String phone = null;
        int points = 50;
    }

    /** Ví dụ: Account{username=an, password=***}. Field null thì in null, kể cả khi có @Mask. */
    static String describe(Object obj) throws IllegalAccessException {
        return "";    // TODO
    }

    public static void main(String[] args) throws Exception {
        String text = describe(new Account());
        check("nội dung", "Account{username=an, password=***, phone=null, points=50}", text);
        check("không lộ mật khẩu", false, text.contains("123456") || text.isEmpty());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `@Retention(RUNTIME)` là bắt buộc. `@Target(FIELD)` để không ai đặt nhầm chỗ.
- `StringJoiner` nhận ba tham số: dấu ngăn cách, phần đầu, phần cuối.
</details>

<details>
<summary>Lời giải</summary>

Annotation chỉ đánh dấu. Việc che dữ liệu do `describe` làm khi đọc thấy dấu đó.

```java
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.FIELD)
@interface Mask { }

StringJoiner sj = new StringJoiner(", ", obj.getClass().getSimpleName() + "{", "}");
for (Field f : obj.getClass().getDeclaredFields()) {
    f.setAccessible(true);
    Object value = f.get(obj);
    boolean hide = value != null && f.isAnnotationPresent(Mask.class);
    sj.add(f.getName() + "=" + (hide ? "***" : value));
}
return sj.toString();
```
</details>

## Tóm tắt 30 giây

> Annotation là metadata, bản thân nó không làm gì. Nó có tác dụng khi trình biên dịch, annotation processor hoặc framework đọc nó và hành động. `@Retention` quyết định annotation tồn tại tới lúc biên dịch, trong file class, hay tới lúc chạy. Muốn đọc bằng reflection thì phải là `RUNTIME`. `@Target` giới hạn chỗ đặt annotation. Spring đọc annotation qua reflection để tạo bean và proxy.

## Nguồn tham khảo

- [Jenkov: Java Annotations](https://jenkov.com/tutorials/java/annotations.html)

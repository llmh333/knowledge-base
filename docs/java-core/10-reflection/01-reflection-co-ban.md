---
title: "Reflection: Class, Field, Method, Constructor"
sidebar_label: Reflection cơ bản
description: Reflection là gì, lấy đối tượng Class, đọc và sửa field, gọi method, tạo object qua constructor, truy cập private, đọc annotation lúc chạy, cách Spring, Hibernate, Jackson dùng reflection, nhược điểm và giới hạn của module.
tags: [reflection, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Reflection là gì? Cho ví dụ thực tế.
- Spring dùng reflection ở đâu?
- `getFields()` và `getDeclaredFields()` khác nhau thế nào?
- Reflection có nhược điểm gì?

## Bản chất: chương trình tự soi chính nó

Bình thường, code biết trước mình làm việc với class nào: `user.getName()`. **Reflection** cho phép chương trình **lúc chạy** mới tìm hiểu một class có những field, method, constructor, annotation nào, rồi đọc, sửa, gọi chúng, mà **không cần biết tên class lúc viết code**.

Đây là nền tảng của gần như mọi framework Java:

| Framework | Dùng reflection để |
|---|---|
| **Spring** | Quét các class có `@Component`, tạo object qua constructor, tiêm dependency vào field có `@Autowired`, gọi method có `@GetMapping` khi có request |
| **Hibernate / JPA** | Đọc `@Entity`, `@Column` để biết bảng và cột, gán giá trị từ `ResultSet` vào field của entity |
| **Jackson** | Duyệt các field hoặc getter để chuyển object thành JSON và ngược lại |
| **JUnit** | Tìm và gọi các method có `@Test` |
| **Lombok, MapStruct** | **Không** dùng reflection: chúng sinh code lúc biên dịch (annotation processing) |

## Đối tượng Class: điểm bắt đầu

Mỗi class được nạp vào JVM có đúng **một** object `java.lang.Class` mô tả nó. Có ba cách lấy:

```java
Class<?> c1 = String.class;                         // biết class lúc viết code
Class<?> c2 = "hello".getClass();                   // từ một object
Class<?> c3 = Class.forName("java.lang.String");    // chỉ biết tên dưới dạng chuỗi (đọc từ cấu hình)
// c1 == c2 == c3
```

Từ `Class` lấy được: tên (`getName`, `getSimpleName`), modifier (`Modifier.isAbstract`...), package, lớp cha (`getSuperclass`), interface (`getInterfaces`), và các thành phần bên dưới.

### getXxx và getDeclaredXxx

| Method | Trả về |
|---|---|
| `getFields()`, `getMethods()`, `getConstructors()` | Chỉ thành phần **public**, **kể cả kế thừa** từ lớp cha |
| `getDeclaredFields()`, `getDeclaredMethods()`, `getDeclaredConstructors()` | **Mọi** thành phần (kể cả private), nhưng **chỉ khai báo trong chính class đó** |

Muốn lấy cả field private của lớp cha, phải đi ngược lên bằng `getSuperclass()` và gọi `getDeclaredFields()` ở từng cấp.

## Ví dụ: mini validator và mini "Jackson"

```java title="ReflectionDemo.java"
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.List;
import java.util.StringJoiner;

public class ReflectionDemo {
    // Annotation phải có RetentionPolicy.RUNTIME thì reflection mới đọc được lúc chạy
    @Retention(RetentionPolicy.RUNTIME)
    @Target(ElementType.FIELD)
    @interface NotBlank { String message() default "không được để trống"; }

    @Retention(RetentionPolicy.RUNTIME)
    @Target(ElementType.FIELD)
    @interface Min { int value(); }

    static class User {
        @NotBlank private String username;
        @NotBlank(message = "email bắt buộc") private String email;
        @Min(18) private int age;
        private static int counter = 0;

        public User() { }
        public User(String username, String email, int age) {
            this.username = username; this.email = email; this.age = age;
        }
        private String secret() { return "chỉ gọi được qua reflection"; }
        public String greet(String prefix) { return prefix + " " + username; }
    }

    // Validator tổng quát: không biết trước class nào, chỉ dựa vào annotation
    static List<String> validate(Object obj) throws IllegalAccessException {
        List<String> errors = new ArrayList<>();
        for (Field f : obj.getClass().getDeclaredFields()) {
            if (Modifier.isStatic(f.getModifiers())) continue;
            f.setAccessible(true);                                  // cho phép đọc field private
            Object value = f.get(obj);
            NotBlank nb = f.getAnnotation(NotBlank.class);
            if (nb != null && (value == null || value.toString().isBlank())) {
                errors.add(f.getName() + ": " + nb.message());
            }
            Min min = f.getAnnotation(Min.class);
            if (min != null && ((Integer) value) < min.value()) {
                errors.add(f.getName() + ": phải từ " + min.value() + " trở lên");
            }
        }
        return errors;
    }

    // "Jackson" tối giản: chuyển object bất kỳ thành JSON
    static String toJson(Object obj) throws IllegalAccessException {
        StringJoiner json = new StringJoiner(", ", "{", "}");
        for (Field f : obj.getClass().getDeclaredFields()) {
            if (Modifier.isStatic(f.getModifiers())) continue;
            f.setAccessible(true);
            Object v = f.get(obj);
            json.add("\"" + f.getName() + "\": " + (v instanceof String ? "\"" + v + "\"" : v));
        }
        return json.toString();
    }

    public static void main(String[] args) throws Exception {
        Class<?> clazz = Class.forName(ReflectionDemo.class.getName() + "$User");  // tên lớp lồng dùng dấu $
        System.out.println("class: " + clazz.getSimpleName());

        // Tạo object qua constructor có tham số
        Constructor<?> ctor = clazz.getConstructor(String.class, String.class, int.class);
        Object user = ctor.newInstance("an", "", 16);

        System.out.println("lỗi: " + validate(user));
        System.out.println("json: " + toJson(user));

        // Gọi method public theo tên
        Method greet = clazz.getMethod("greet", String.class);
        System.out.println(greet.invoke(user, "Xin chào"));

        // Gọi method private
        Method secret = clazz.getDeclaredMethod("secret");
        secret.setAccessible(true);
        System.out.println(secret.invoke(user));

        // Sửa field private
        Field age = clazz.getDeclaredField("age");
        age.setAccessible(true);
        age.setInt(user, 20);
        System.out.println("sau khi sửa: " + toJson(user));

        // Record: lấy các thành phần
        record Point(int x, int y) { }
        for (var rc : Point.class.getRecordComponents()) {
            System.out.print(rc.getName() + ":" + rc.getType() + " ");
        }
        System.out.println();

        // Giới hạn của module: không mở được field private bên trong JDK
        try {
            Field value = String.class.getDeclaredField("value");
            value.setAccessible(true);
        } catch (RuntimeException e) {
            System.out.println("JDK chặn: " + e.getClass().getSimpleName());
        }
    }
}
```

## Nhược điểm của reflection

| Nhược điểm | Giải thích |
|---|---|
| **Chậm hơn** | Phải tra cứu theo tên, kiểm tra quyền truy cập, boxing tham số. JIT khó tối ưu. Các framework thường lấy `Field`/`Method` **một lần** rồi lưu lại để dùng nhiều lần |
| **Mất kiểm tra lúc biên dịch** | Gõ sai tên method thành `"greett"` chỉ lỗi lúc chạy (`NoSuchMethodException`). Đổi tên field trong IDE thì chuỗi tên trong reflection không được đổi theo |
| **Phá vỡ đóng gói** | `setAccessible(true)` đọc và sửa được cả field `private`, kể cả field `final` (với class thường) |
| **Code khó đọc, khó debug** | Nhiều checked exception (`NoSuchMethodException`, `IllegalAccessException`, `InvocationTargetException`...) |

:::caution[Bẫy phỏng vấn]
- **Annotation chỉ đọc được bằng reflection khi có `@Retention(RetentionPolicy.RUNTIME)`.** Mặc định là `CLASS`: có trong file `.class` nhưng không đọc được lúc chạy. Quên khai báo thì `getAnnotation()` trả về `null` dù annotation vẫn nằm trên field.
- **Exception từ method được gọi bị bọc** trong `InvocationTargetException`. Lấy exception thật bằng `e.getCause()`.
- **Từ Java 16, JDK đóng gói chặt các package bên trong** (strong encapsulation): `setAccessible(true)` lên field private của class JDK (như `String.value`) ném `InaccessibleObjectException`, trừ khi chạy với `--add-opens`. Các thư viện cũ dựa vào việc này phải cập nhật.
:::

:::tip[Góc senior]
- Ứng dụng nghiệp vụ hiếm khi cần tự viết reflection. Hiểu nó chủ yếu để **hiểu framework làm gì phía sau**, và để debug các lỗi như "No default constructor" của Hibernate hay "No serializer found" của Jackson.
- Vì reflection chậm và khó tối ưu, một số framework mới (Micronaut, Quarkus, Spring AOT cho GraalVM native image) chuyển phần lớn công việc sang **lúc biên dịch**.
- `MethodHandle` (Java 7) là một cách gọi method động khác, nhanh hơn reflection sau khi JIT tối ưu.
:::

## Tự kiểm tra

<details>
<summary>Tại sao Hibernate yêu cầu entity phải có constructor không tham số?</summary>

Khi đọc dữ liệu từ database, Hibernate không biết giá trị nào ứng với tham số nào của constructor bạn viết. Nó tạo object rỗng bằng constructor không tham số (qua reflection), rồi gán từng giá trị cột vào field hoặc setter. Constructor đó có thể là `protected`.
</details>

<details>
<summary>getMethods() có trả về method private của chính class không?</summary>

Không. `getMethods()` chỉ trả về method **public** (kể cả kế thừa từ lớp cha và từ `Object`). Muốn lấy method private của chính class thì dùng `getDeclaredMethods()`.
</details>

## Tóm tắt 30 giây

> Reflection cho phép chương trình lúc chạy mới tìm hiểu class: field, method, constructor, annotation, rồi đọc, sửa, gọi chúng mà không cần biết tên class lúc viết code. Bắt đầu từ object `Class` (lấy bằng `.class`, `getClass()`, `Class.forName`). `getDeclaredXxx` lấy mọi thành phần của chính class, `getXxx` lấy thành phần public kể cả kế thừa, và `setAccessible(true)` để truy cập private. Spring, Hibernate, Jackson, JUnit đều dựa vào reflection. Nhược điểm: chậm, mất kiểm tra lúc biên dịch, phá vỡ đóng gói. Annotation phải có `RetentionPolicy.RUNTIME` mới đọc được.

## Nguồn tham khảo

- [Jenkov: Java Reflection - Classes](https://jenkov.com/tutorials/java-reflection/classes.html)
- [Jenkov: Java Reflection - Fields](https://jenkov.com/tutorials/java-reflection/fields.html)
- [Jenkov: Java Reflection - Methods](https://jenkov.com/tutorials/java-reflection/methods.html)
- [Jenkov: Java Reflection - Constructors](https://jenkov.com/tutorials/java-reflection/constructors.html)
- [Jenkov: Java Reflection - Private Fields and Methods](https://jenkov.com/tutorials/java-reflection/private-fields-and-methods.html)
- [Jenkov: Java Reflection - Annotations](https://jenkov.com/tutorials/java-reflection/annotations.html)

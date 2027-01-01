---
title: "Reflection: Class, Field, Method, Constructor"
sidebar_label: Reflection cơ bản
description: Reflection là gì, lấy đối tượng Class, đọc và sửa field, gọi method, tạo object qua constructor, truy cập private, cách Spring, Hibernate, Jackson dùng reflection, nhược điểm và giới hạn của module.
tags: [reflection]
---

## Câu hỏi tự hỏi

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

## Ví dụ: mini "Jackson"

Đọc annotation bằng reflection đã có ở bài [Annotation](../01-nen-tang/11-annotation.md). Ở đây là phần còn lại: tạo object, đọc và sửa field, gọi method mà không biết class lúc viết code.

```java title="ReflectionDemo.java"
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.StringJoiner;

public class ReflectionDemo {
    static class User {
        private String username;
        private int age;
        private static int counter = 0;

        public User(String username, int age) { this.username = username; this.age = age; }
        private String secret() { return "chỉ gọi được qua reflection"; }
        public String greet(String prefix) { return prefix + " " + username; }
    }

    // "Jackson" tối giản: chuyển object BẤT KỲ thành JSON, không biết trước class
    static String toJson(Object obj) throws IllegalAccessException {
        StringJoiner json = new StringJoiner(", ", "{", "}");
        for (Field f : obj.getClass().getDeclaredFields()) {
            if (Modifier.isStatic(f.getModifiers())) continue;
            f.setAccessible(true);                                  // cho phép đọc field private
            Object v = f.get(obj);
            json.add("\"" + f.getName() + "\": " + (v instanceof String ? "\"" + v + "\"" : v));
        }
        return json.toString();
    }

    public static void main(String[] args) throws Exception {
        Class<?> clazz = Class.forName(ReflectionDemo.class.getName() + "$User");  // tên lớp lồng dùng dấu $
        System.out.println("class: " + clazz.getSimpleName());

        // Tạo object qua constructor có tham số
        Constructor<?> ctor = clazz.getConstructor(String.class, int.class);
        Object user = ctor.newInstance("an", 16);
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

:::caution[Bẫy thường gặp]
- **Exception từ method được gọi bị bọc** trong `InvocationTargetException`. Lấy exception thật bằng `e.getCause()`.
- **Từ Java 16, JDK đóng gói chặt các package bên trong** (strong encapsulation): `setAccessible(true)` lên field private của class JDK (như `String.value`) ném `InaccessibleObjectException`, trừ khi chạy với `--add-opens`. Các thư viện cũ dựa vào việc này phải cập nhật.
:::

:::tip[Góc senior]
Ứng dụng nghiệp vụ hiếm khi cần tự viết reflection. Hiểu nó chủ yếu để **hiểu framework làm gì phía sau**, và để debug các lỗi như "No default constructor" của Hibernate hay "No serializer found" của Jackson.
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

## Thực hành

### 1. Đoán kết quả



```java title="ReflectPredict.java"
import java.lang.reflect.InvocationTargetException;
import java.util.Arrays;

public class ReflectPredict {
    static class Parent {
        public int a;
        private int b;
        public void hello() { }
    }
    static class Child extends Parent {
        public int c;
        private int d;
        private void secret() { }
        public static int twice(Integer x) { return x * 2; }
        public void fail() { throw new IllegalStateException("hỏng"); }
    }

    static String names(java.lang.reflect.Field[] fields) {
        return Arrays.stream(fields).map(f -> f.getName()).sorted().toList().toString();
    }

    public static void main(String[] args) throws Exception {
        System.out.println(names(Child.class.getFields()));             // (1)
        System.out.println(names(Child.class.getDeclaredFields()));     // (2)
        try {
            Child.class.getMethod("secret");
        } catch (NoSuchMethodException e) {
            System.out.println("không thấy secret");                    // (3)
        }
        System.out.println(Child.class.getMethod("twice", Integer.class).invoke(null, 21)); // (4)
        try {
            Child.class.getMethod("twice", int.class);
        } catch (NoSuchMethodException e) {
            System.out.println("int khác Integer");                     // (5)
        }
        try {
            Child.class.getMethod("fail").invoke(new Child());
        } catch (InvocationTargetException e) {
            System.out.println(e.getMessage() + " / " + e.getCause().getMessage()); // (6)
        }
        System.out.println(int[].class.getName() + " " + Child.class.getSuperclass().getSimpleName()); // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
[a, c]
[c, d]
không thấy secret
42
int khác Integer
null / hỏng
[I Parent
```

- (1) `getFields` lấy field `public`, **kể cả của lớp cha**. (2) `getDeclaredFields` lấy mọi field khai báo trong chính class đó, kể cả `private`, nhưng không có của lớp cha.
- (3) `getMethod` chỉ tìm method `public`.
- (4) Method `static` không cần object nên truyền `null`.
- (5) Kiểu tham số phải khớp chính xác, không tự boxing khi tìm.
- (6) Exception thật nằm trong `getCause()`. Message của lớp bọc là `null`.
</details>

### 2. Sửa lỗi

Chuyển object thành `Map` nhưng thiếu `id`.

```java title="MissingParent.java"
import java.lang.reflect.Field;
import java.util.Map;
import java.util.TreeMap;

public class MissingParent {
    static class BaseEntity { private long id = 7; }
    static class User extends BaseEntity { private String name = "An"; }

    static Map<String, Object> toMap(Object obj) throws IllegalAccessException {
        Map<String, Object> map = new TreeMap<>();
        for (Field f : obj.getClass().getDeclaredFields()) {
            f.setAccessible(true);
            map.put(f.getName(), f.get(obj));
        }
        return map;
    }

    public static void main(String[] args) throws IllegalAccessException {
        System.out.println(toMap(new User()) + " (mong đợi {id=7, name=An})");
    }
}
```

<details>
<summary>Lời giải</summary>

`getDeclaredFields()` không lấy field của lớp cha, và `getFields()` thì chỉ lấy `public`. Muốn có tất cả thì phải tự đi ngược lên bằng `getSuperclass()`. Hibernate và Jackson cũng làm như vậy.

Dùng `putIfAbsent` để field của lớp con được ưu tiên khi trùng tên.

```java
for (Class<?> c = obj.getClass(); c != Object.class; c = c.getSuperclass()) {
    for (Field f : c.getDeclaredFields()) {
        f.setAccessible(true);
        map.putIfAbsent(f.getName(), f.get(obj));
    }
}
```
</details>

### 3. Tự viết

Viết một DI container thu nhỏ: `get(Class)` tạo object qua constructor, tự tạo các tham số của nó, và mỗi class chỉ có một object. Đây là phần lõi của Spring.

```java title="MiniContainer.java"
import java.lang.reflect.Constructor;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

public class MiniContainer {
    interface Repo { String load(); }
    static class DbRepo implements Repo {
        static int created = 0;
        DbRepo() { created++; }
        public String load() { return "dữ liệu"; }
    }
    static class Service {
        final Repo repo;
        Service(Repo repo) { this.repo = repo; }
    }
    static class Controller {
        final Service service;
        final Repo repo;
        Controller(Service service, Repo repo) { this.service = service; this.repo = repo; }
    }
    static class A { A(B b) { } }
    static class B { B(A a) { } }

    private final Map<Class<?>, Class<?>> bindings = new HashMap<>();
    private final Map<Class<?>, Object> singletons = new HashMap<>();
    private final Set<Class<?>> creating = new LinkedHashSet<>();

    <T> void bind(Class<T> type, Class<? extends T> implementation) { bindings.put(type, implementation); }

    <T> T get(Class<T> type) {
        return null;    // TODO
    }

    static String cycle(MiniContainer c) {
        try {
            c.get(A.class);
            return "không lỗi";
        } catch (IllegalStateException e) {
            return e.getMessage();
        }
    }

    public static void main(String[] args) {
        MiniContainer c = new MiniContainer();
        c.bind(Repo.class, DbRepo.class);
        Controller controller = c.get(Controller.class);
        check("tạo được cả cây phụ thuộc", "dữ liệu", controller == null ? null : controller.service.repo.load());
        check("dùng chung một Repo", true, controller != null && controller.repo == controller.service.repo);
        check("Repo chỉ được tạo một lần", 1, DbRepo.created);
        check("get lần hai trả về cùng object", true, controller != null && c.get(Controller.class) == controller);
        check("phát hiện phụ thuộc vòng", "Phụ thuộc vòng tại A", cycle(c));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `getDeclaredConstructors()[0].getParameterTypes()` cho biết cần tạo những gì trước.
- Gọi đệ quy `get(...)` cho từng tham số.
- Giữ một `Set` các class đang tạo dở để phát hiện vòng lặp, nếu không sẽ bị `StackOverflowError`.
</details>

<details>
<summary>Lời giải</summary>

Đây là lý do Spring báo `BeanCurrentlyInCreationException` khi hai bean cần nhau qua constructor: chưa bean nào tạo xong để đưa cho bean kia.

```java
Class<?> target = bindings.getOrDefault(type, type);
Object existing = singletons.get(target);
if (existing != null) return type.cast(existing);
if (!creating.add(target)) throw new IllegalStateException("Phụ thuộc vòng tại " + target.getSimpleName());
try {
    Constructor<?> constructor = target.getDeclaredConstructors()[0];
    constructor.setAccessible(true);
    Class<?>[] types = constructor.getParameterTypes();
    Object[] args = new Object[types.length];
    for (int i = 0; i < types.length; i++) args[i] = get(types[i]);
    Object created = constructor.newInstance(args);
    singletons.put(target, created);
    return type.cast(created);
} catch (ReflectiveOperationException e) {
    throw new IllegalStateException("Không tạo được " + target.getSimpleName(), e);
} finally {
    creating.remove(target);
}
```
</details>

## Tóm tắt 30 giây

> Reflection cho phép chương trình lúc chạy mới tìm hiểu class: field, method, constructor, annotation, rồi đọc, sửa, gọi chúng mà không cần biết tên class lúc viết code. Bắt đầu từ object `Class` (lấy bằng `.class`, `getClass()`, `Class.forName`). `getDeclaredXxx` lấy mọi thành phần của chính class, `getXxx` lấy thành phần public kể cả kế thừa, và `setAccessible(true)` để truy cập private. Spring, Hibernate, Jackson, JUnit đều dựa vào reflection. Nhược điểm: chậm, mất kiểm tra lúc biên dịch, phá vỡ đóng gói. 

## Nguồn tham khảo

- [Jenkov: Java Reflection - Classes](https://jenkov.com/tutorials/java-reflection/classes.html)
- [Jenkov: Java Reflection - Fields](https://jenkov.com/tutorials/java-reflection/fields.html)
- [Jenkov: Java Reflection - Methods](https://jenkov.com/tutorials/java-reflection/methods.html)
- [Jenkov: Java Reflection - Constructors](https://jenkov.com/tutorials/java-reflection/constructors.html)
- [Jenkov: Java Reflection - Private Fields and Methods](https://jenkov.com/tutorials/java-reflection/private-fields-and-methods.html)
- [Jenkov: Java Reflection - Annotations](https://jenkov.com/tutorials/java-reflection/annotations.html)

---
title: Type erasure
description: Trình biên dịch xóa thông tin generics thế nào, những giới hạn do type erasure gây ra, heap pollution, cách lấy lại thông tin kiểu bằng type token.
tags: [generics]
---

## Câu hỏi tự hỏi

- Type erasure là gì? Tại sao Java lại chọn cách này?
- Tại sao không viết được `new T()` hay `new T[10]`?
- `List<String>` và `List<Integer>` lúc chạy có khác nhau không?
- Tại sao Jackson cần `new TypeReference<List<User>>() {}`?

## Bản chất: generics chỉ tồn tại lúc biên dịch

Khi biên dịch, `javac` dùng thông tin generics để **kiểm tra kiểu**, rồi **xóa** nó đi trong bytecode:

1. Thay tham số kiểu bằng **giới hạn** của nó: `T` thành `Object`, còn `T extends Comparable<T>` thành `Comparable`.
2. **Tự chèn lệnh ép kiểu** ở những chỗ lấy giá trị ra.
3. Sinh thêm **bridge method** khi cần để đa hình vẫn hoạt động đúng.

```java
// Bạn viết:                         // Bytecode tương đương:
List<String> list = new ArrayList<>(); List list = new ArrayList();
list.add("An");                        list.add("An");
String s = list.get(0);                String s = (String) list.get(0); // cast do javac chèn vào
```

Lúc chạy, JVM **không hề biết** list đó là `List<String>`. Nó chỉ thấy một `ArrayList`.

### Tại sao Java chọn cách này?

Generics xuất hiện ở **Java 5** (năm 2004), khi đã có hàng tỷ dòng code Java và rất nhiều thư viện viết theo kiểu cũ. Type erasure giúp code mới dùng generics vẫn **chạy chung được với code và thư viện cũ** mà không cần thay đổi JVM. Cái giá phải trả là những giới hạn bên dưới. C# thì ngược lại: giữ thông tin generics lúc chạy (reified generics), nhưng phải tạo bộ collection mới hoàn toàn.

## Những giới hạn do type erasure

```java title="TypeErasureDemo.java"
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.List;

public class TypeErasureDemo {

    // "Super type token": lớp con ẩn danh GIỮ LẠI thông tin kiểu trong khai báo class
    static abstract class TypeRef<T> {
        final Type type;
        protected TypeRef() {
            ParameterizedType superType = (ParameterizedType) getClass().getGenericSuperclass();
            this.type = superType.getActualTypeArguments()[0];
        }
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    public static void main(String[] args) {
        // 1. Lúc chạy, List<String> và List<Integer> là CÙNG MỘT class
        List<String> strings = new ArrayList<>();
        List<Integer> ints = new ArrayList<>();
        System.out.println(strings.getClass() == ints.getClass()); // true

        // 2. Heap pollution: raw type cho phép nhét sai kiểu, lỗi nổ ra ở chỗ KHÁC
        List raw = strings;
        raw.add(42);                         // chỉ bị cảnh báo, không lỗi
        System.out.println("Kích thước: " + strings.size()); // vẫn chạy bình thường
        try {
            String s = strings.get(0);       // cast tự chèn (String) mới ném lỗi, ở đây
        } catch (ClassCastException e) {
            System.out.println("ClassCastException ở nơi đọc, không phải nơi ghi");
        }

        // 3. Thông tin generics trong KHAI BÁO (class, field, method) thì vẫn được giữ lại
        TypeRef<List<String>> ref = new TypeRef<>() {};  // dấu {} tạo lớp con ẩn danh
        System.out.println(ref.type);                    // java.util.List<java.lang.String>
    }
}
```

| Không làm được | Vì sao | Cách thay thế |
|---|---|---|
| `new T()` | Lúc chạy không biết `T` là class nào | Truyền `Class<T>` hoặc `Supplier<T>` vào |
| `new T[10]` | Mảng cần biết kiểu phần tử lúc chạy | Dùng `List<T>`, hoặc `Array.newInstance(clazz, n)` |
| `obj instanceof List<String>` | Lúc chạy chỉ còn `List` | `obj instanceof List<?>` |
| `List<int>` | Sau khi xóa, phần tử phải là `Object` | Dùng wrapper `List<Integer>` |
| `static T value;` | Field static dùng chung cho mọi tham số kiểu | Không có |
| Overload `f(List<String>)` và `f(List<Integer>)` | Sau khi xóa, hai method có cùng chữ ký `f(List)` | Đặt tên method khác nhau |
| `catch (T e)`, class generic kế thừa `Throwable` | Cơ chế catch cần biết kiểu lúc chạy | Không có |

Biến `List<String>` mà thực chất chứa phần tử không phải `String` gọi là **heap pollution**: lỗi không nổ ở chỗ ghi sai mà ở một chỗ đọc rất xa. Vì vậy **không dùng raw type** và **không bỏ qua cảnh báo `unchecked`**.

## Lấy lại thông tin kiểu: type token

Thông tin generics bị xóa khỏi **object**, nhưng vẫn được lưu trong **khai báo**: kiểu của field, tham số method, lớp cha của một class. Reflection đọc được những thông tin này.

Các thư viện tận dụng điều đó qua kỹ thuật **super type token**: tạo một **lớp con ẩn danh** (`new TypeReference<...>() {}`). Khai báo của lớp con đó ghi lại đầy đủ kiểu generics, giống như `TypeRef` trong ví dụ trên.

```java
// Jackson: muốn đọc JSON thành List<User>, không phải List<LinkedHashMap>
List<User> users = objectMapper.readValue(json, new TypeReference<List<User>>() {});

// Spring RestTemplate / WebClient
ResponseEntity<List<User>> res = restTemplate.exchange(url, HttpMethod.GET, null,
        new ParameterizedTypeReference<List<User>>() {});
```

Nếu chỉ truyền `List.class`, thư viện không biết phần tử là `User` nên đành tạo ra các `LinkedHashMap`. Code sẽ ném `ClassCastException` khi bạn lấy phần tử ra dùng như `User`.

## Tự kiểm tra

<details>
<summary>Sau type erasure, method static &lt;T extends Comparable&lt;T&gt;&gt; T max(List&lt;T&gt; list) có chữ ký thế nào trong bytecode?</summary>

`static Comparable max(List list)`. `T` được thay bằng giới hạn đầu tiên của nó là `Comparable`, và nơi gọi được chèn thêm cast về kiểu cụ thể.
</details>

<details>
<summary>Tại sao new ArrayList&lt;String&gt;[10] bị lỗi biên dịch, còn new ArrayList&lt;?&gt;[10] thì không?</summary>

Mảng kiểm tra kiểu phần tử lúc chạy, nhưng lúc chạy không thể phân biệt `ArrayList<String>` với `ArrayList<Integer>`, nên mảng không đảm bảo an toàn được. Java cấm tạo mảng của kiểu generic cụ thể. `ArrayList<?>` thì không hứa hẹn kiểu phần tử nào, nên được phép.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="ErasurePredict.java"
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;

public class ErasurePredict {
    static class Box<T> { public T get() { return null; } }
    static class NumBox<T extends Number> { public T get() { return null; } }

    @SuppressWarnings("unchecked")
    static <T> T unsafe(Object o) { return (T) o; }

    public static void main(String[] args) throws Exception {
        Method a = Box.class.getMethod("get");
        Method b = NumBox.class.getMethod("get");
        System.out.println(a.getReturnType().getSimpleName());       // (1)
        System.out.println(b.getReturnType().getSimpleName());       // (2)
        System.out.println(a.getGenericReturnType());                // (3)
        Object o = new ArrayList<Integer>();
        System.out.println(o instanceof List<?>);                    // (4)
        Object same = ErasurePredict.<Integer>unsafe("chuỗi");
        System.out.println(same);                                    // (5)
        try {
            Integer n = unsafe("chuỗi");
        } catch (ClassCastException e) {
            System.out.println("ClassCastException");                // (6)
        }
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
Object
Number
T
true
chuỗi
ClassCastException
```

- (1), (2) Sau khi biên dịch, `T` bị thay bằng `Object`, hoặc bằng giới hạn trên đầu tiên của nó.
- (3) Thông tin trong **khai báo** vẫn được giữ lại và đọc được bằng reflection.
- (4) Chỉ kiểm tra được `List<?>`. Viết `o instanceof List<Integer>` với `o` là `Object` thì lỗi biên dịch.
- (5) `(T) o` không kiểm tra gì lúc chạy, và kết quả được gán vào `Object` nên không có phép ép kiểu nào.
- (6) Gán vào `Integer` thì trình biên dịch chèn phép ép kiểu ở **bên gọi**, và lỗi xảy ra tại đó.
</details>

### 2. Sửa lỗi

Hai method này không biên dịch được. Sửa mà vẫn giữ được hai cách in khác nhau.

```java title="ClashBug.java"
import java.util.List;

public class ClashBug {
    static String print(List<String> names) { return String.join(", ", names); }
    static String print(List<Integer> numbers) {
        return "tổng " + numbers.stream().mapToInt(Integer::intValue).sum();
    }

    public static void main(String[] args) {
        System.out.println(print(List.of("An", "Bình")));
        System.out.println(print(List.of(1, 2, 3)));
    }
}
```

<details>
<summary>Lời giải</summary>

Sau type erasure, cả hai đều thành `print(List)`: trùng chữ ký, nên báo `name clash`. Không có cách nào overload theo tham số kiểu. Đặt tên khác nhau là cách rõ ràng nhất.

```java
static String printNames(List<String> names) { return String.join(", ", names); }
static String printNumbers(List<Integer> numbers) {
    return "tổng " + numbers.stream().mapToInt(Integer::intValue).sum();
}

System.out.println(printNames(List.of("An", "Bình")));
System.out.println(printNumbers(List.of(1, 2, 3)));
```
</details>

### 3. Tự viết

Viết `TypedMap`: mỗi key là một `Class<T>`, lấy ra đúng kiểu `T` mà bên gọi không phải ép kiểu. Giá trị sai kiểu (do raw type) phải bị chặn ngay lúc `put`.

```java title="TypedMapDemo.java"
import java.util.HashMap;
import java.util.Map;

public class TypedMapDemo {
    static class TypedMap {
        private final Map<Class<?>, Object> values = new HashMap<>();

        <T> void put(Class<T> type, T value) { }            // TODO
        <T> T get(Class<T> type) { return null; }           // TODO
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    static String putWrongType(TypedMap map) {
        try {
            map.put((Class) Integer.class, "không phải số");
            return "lọt qua";
        } catch (ClassCastException e) {
            return "bị chặn";
        }
    }

    public static void main(String[] args) {
        TypedMap map = new TypedMap();
        map.put(String.class, "xin chào");
        map.put(Integer.class, 42);
        String s = map.get(String.class);       // không cần ép kiểu
        Integer n = map.get(Integer.class);
        check("lấy String", "xin chào", s);
        check("lấy Integer", 42, n);
        check("chưa có thì null", null, map.get(Double.class));
        check("sai kiểu bị chặn khi put", "bị chặn", putWrongType(map));
        check("giá trị cũ còn nguyên", 42, map.get(Integer.class));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `Class<T>` có method `cast(Object)`: kiểm tra kiểu lúc chạy và trả về `T`.
</details>

<details>
<summary>Lời giải</summary>

`Class<T>` mang thông tin kiểu sống sót qua type erasure. Spring cũng dùng cách này: `context.getBean(OrderService.class)`.

```java
<T> void put(Class<T> type, T value) {
    values.put(type, type.cast(value));             // ném lỗi ngay nếu sai kiểu
}
<T> T get(Class<T> type) {
    return type.cast(values.get(type));             // không cần @SuppressWarnings
}
```
</details>

## Tóm tắt 30 giây

> Generics chỉ tồn tại lúc biên dịch: `javac` kiểm tra kiểu rồi xóa đi, thay `T` bằng giới hạn của nó (thường là `Object`) và tự chèn cast. Java chọn cách này để tương thích ngược với code viết trước Java 5. Hệ quả là không thể `new T()`, không tạo được mảng `T[]`, không `instanceof List<String>` được, và không overload được theo tham số kiểu. Thông tin generics trong khai báo vẫn còn, nên Jackson và Spring dùng `TypeReference` để lấy lại kiểu đầy đủ.

## Nguồn tham khảo

- [Jenkov: Java Generics - Class Objects as Type Literals](https://jenkov.com/tutorials/java-generics/class-objects-as-type-literals.html)
- [Jenkov: Java Reflection - Generics](https://jenkov.com/tutorials/java-reflection/generics.html)

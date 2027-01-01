---
title: Generic class và generic method
sidebar_label: Generic class và method
description: Vì sao cần generics, generic class, generic interface, generic method, type inference, bounded type, Class<T> làm type token, cài đặt Iterable.
tags: [generics]
---

## Câu hỏi tự hỏi

- Generics giải quyết vấn đề gì? Trước Java 5 người ta viết thế nào?
- Viết một generic method như thế nào? Đặt `<T>` ở đâu?
- Bounded type (`<T extends Comparable<T>>`) dùng để làm gì?
- Spring Data `JpaRepository<User, Long>` dùng generics thế nào?

## Vì sao cần generics?

Trước Java 5, collection chứa mọi thứ dưới dạng `Object`:

```java
List list = new ArrayList();      // raw type: không biết bên trong chứa gì
list.add("An");
list.add(42);                     // trình biên dịch không ngăn
String name = (String) list.get(1); // ClassCastException lúc CHẠY
```

Generics đưa thông tin kiểu vào code để **trình biên dịch kiểm tra giúp bạn**:

```java
List<String> list = new ArrayList<>();
list.add(42);                     // LỖI BIÊN DỊCH: phát hiện ngay khi viết code
String name = list.get(0);        // không cần ép kiểu
```

Ba lợi ích:
1. **An toàn kiểu**: lỗi chuyển từ lúc chạy sang lúc biên dịch.
2. **Không cần ép kiểu** khi lấy dữ liệu ra.
3. **Tái sử dụng code**: viết một lần, dùng cho mọi kiểu dữ liệu.

## Generic class và generic interface

Khai báo **tham số kiểu** trong cặp ngoặc nhọn sau tên class. Quy ước đặt tên: `T` (Type), `E` (Element), `K` / `V` (Key / Value), `R` (Result), `ID`.

```java
public class Pair<K, V> {
    private final K key;
    private final V value;
    public Pair(K key, V value) { this.key = key; this.value = value; }
    public K getKey() { return key; }
    public V getValue() { return value; }
}

Pair<String, Integer> p = new Pair<>("tuổi", 25); // diamond <>: tự suy ra kiểu từ khai báo bên trái
```

Generic interface hoạt động giống hệt. Đây chính là cách Spring Data hoạt động:

```java
public interface CrudRepository<T, ID> {
    Optional<T> findById(ID id);
    T save(T entity);
    List<T> findAll();
}

public interface UserRepository extends CrudRepository<User, Long> { }
// Spring tự sinh cài đặt: findById nhận Long, trả về Optional<User>
```

## Generic method

Một method có thể tự khai báo tham số kiểu riêng, **độc lập** với class. Cặp `<T>` đặt **trước kiểu trả về**:

```java
public static <T> List<T> repeat(T item, int times) { ... }
//            ^^^ khai báo T       ^ dùng T

List<String> a = repeat("x", 3);        // trình biên dịch tự suy ra T = String
List<Integer> b = Collections.<Integer>emptyList(); // chỉ định T tường minh (hiếm khi cần)
```

Nhiều method trong thư viện chuẩn là generic method: `List.of(...)`, `Collections.max(...)`, `Optional.of(...)`, `Arrays.asList(...)`.

## Bounded type: giới hạn tham số kiểu

Với `<T>` không giới hạn, trình biên dịch chỉ biết `T` là một `Object`, nên chỉ gọi được các method của `Object`. Muốn gọi `compareTo`, phải nói cho trình biên dịch biết `T` **có** method đó:

```java
public static <T extends Comparable<T>> T max(List<T> list) { ... }
//             ^^^^^^^^^^^^^^^^^^^^^^^ T phải so sánh được với chính nó
```

- `extends` ở đây dùng cho cả class lẫn interface.
- Có thể giới hạn bởi nhiều kiểu: `<T extends Number & Comparable<T>>`. Class phải đứng đầu, các interface theo sau.

## Ví dụ tổng hợp

```java title="GenericsBasicsDemo.java"
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.NoSuchElementException;

public class GenericsBasicsDemo {

    // Generic class
    record Pair<K, V>(K key, V value) {}

    // Generic method có bounded type
    static <T extends Comparable<T>> T max(List<T> list) {
        if (list.isEmpty()) throw new NoSuchElementException("List rỗng");
        T best = list.get(0);
        for (T item : list) {
            if (item.compareTo(best) > 0) best = item;  // gọi được compareTo nhờ bound
        }
        return best;
    }

    // Cài đặt Iterable<T> để dùng được trong vòng for-each
    static class Range implements Iterable<Integer> {
        private final int from, to;
        Range(int from, int to) { this.from = from; this.to = to; }

        @Override
        public Iterator<Integer> iterator() {
            return new Iterator<>() {
                private int current = from;
                @Override public boolean hasNext() { return current < to; }
                @Override public Integer next() {
                    if (!hasNext()) throw new NoSuchElementException();
                    return current++;
                }
            };
        }
    }

    // Class<T> làm "type token": kiểu trả về thay đổi theo tham số truyền vào
    static <T> T newInstance(Class<T> type) throws ReflectiveOperationException {
        return type.getDeclaredConstructor().newInstance();
    }

    public static void main(String[] args) throws Exception {
        Pair<String, Integer> p = new Pair<>("tuổi", 25);
        int age = p.value();                       // không cần ép kiểu
        System.out.println(p.key() + " = " + age);

        System.out.println(max(List.of(3, 9, 4)));            // 9
        System.out.println(max(List.of("táo", "chuối", "xoài"))); // xoài

        for (int i : new Range(1, 4)) System.out.print(i + " "); // 1 2 3
        System.out.println();

        StringBuilder sb = newInstance(StringBuilder.class);  // trả về đúng StringBuilder
        ArrayList<?> list = newInstance(ArrayList.class);
        System.out.println(sb.append("ok") + " " + list.size());
    }
}
```

:::note[Góc senior]
`clazz.newInstance()` đã bị **deprecated từ Java 9**, vì nó có thể ném cả checked exception của constructor mà trình biên dịch không biết. Hãy dùng `getDeclaredConstructor().newInstance()` như ví dụ trên.
:::

## Bẫy thường gặp

:::caution[Bẫy thường gặp]
- **Không dùng kiểu nguyên thủy làm tham số kiểu**: `List<int>` không hợp lệ, phải dùng `List<Integer>`.
- **Đừng dùng raw type** (`List` không có ngoặc nhọn) trong code mới. Raw type tắt toàn bộ kiểm tra kiểu và chỉ còn tồn tại để tương thích với code cũ.
- **Tham số kiểu của class không dùng được trong thành phần `static`**: `static T instance;` là lỗi, vì field static dùng chung cho mọi `Box<String>`, `Box<Integer>`..., nên không thể có một kiểu `T` cụ thể.
- **`T` của generic method che `T` của class** nếu trùng tên. Đặt tên khác đi để tránh nhầm.
:::

## Tự kiểm tra

<details>
<summary>Tại sao trong max(List&lt;T&gt;), nếu khai báo chỉ là &lt;T&gt; thì không gọi được item.compareTo(best)?</summary>

Vì với `<T>` không có giới hạn, trình biên dịch chỉ biết `T` là `Object`, mà `Object` không có `compareTo`. Thêm `T extends Comparable<T>` là cam kết rằng mọi `T` đều có `compareTo`.
</details>

<details>
<summary>Khác nhau giữa List&lt;Object&gt; và raw type List là gì?</summary>

`List<Object>` vẫn được kiểm tra kiểu: nó chứa được mọi object, nhưng bạn không gán được `List<String>` vào biến `List<Object>`. Raw type `List` tắt hẳn kiểm tra: gán được mọi loại list vào, và trình biên dịch chỉ cảnh báo, dẫn tới `ClassCastException` lúc chạy.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="InferPredict.java"
import java.util.ArrayList;
import java.util.List;

public class InferPredict {
    static <T> T pick(T a, T b) { return b; }
    static <T> List<T> listOf(T a, T b) { return new ArrayList<>(List.of(a, b)); }
    static <T extends Comparable<T>> boolean bigger(T a, T b) { return a.compareTo(b) > 0; }
    static String kind(Object o) { return o.getClass().getSimpleName(); }

    public static void main(String[] args) {
        System.out.println(kind(pick(1, 2.5)));                  // (1)
        System.out.println(kind(pick("a", 'b')));                // (2)
        System.out.println(bigger("b", "a"));                    // (3)
        System.out.println(bigger("10", "9"));                   // (4)
        var mixed = listOf(1, "hai");
        mixed.set(0, mixed.get(1));
        System.out.println(mixed);                               // (5)
        System.out.println(InferPredict.<Object>pick("x", 5));   // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
Double
Character
true
false
[hai, hai]
5
```

- (1), (2) Khi hai tham số khác kiểu, `T` được suy luận thành kiểu chung gần nhất, không bị lỗi. Object thật thì vẫn giữ nguyên kiểu: `Double` và `Character`.
- (4) So sánh chuỗi theo từng ký tự, `'1' < '9'`, nên `"10"` nhỏ hơn `"9"`.
- (5) `T` là kiểu chung của `Integer` và `String`, nên gán chuỗi vào vị trí của số là hợp lệ. Kiểu suy luận ra có thể rộng hơn bạn nghĩ.
- (6) Có thể chỉ định `T` bằng tay, đặt trước tên method.

Gọi `bigger(1, "a")` thì lỗi biên dịch: không có `T` nào vừa chứa cả hai vừa là `Comparable<T>`.
</details>

### 2. Sửa lỗi

Chương trình lỗi ở dòng tính tổng, nhưng nguyên nhân nằm ở chỗ khác. Sửa để trình biên dịch tự tìm ra lỗi, rồi sửa dữ liệu sai.

```java title="RawTypeBug.java"
import java.util.ArrayList;
import java.util.List;

public class RawTypeBug {
    static void addDefaults(List prices) {
        prices.add(10_000);
        prices.add("20_000");
    }

    public static void main(String[] args) {
        List<Integer> prices = new ArrayList<>();
        addDefaults(prices);
        int total = 0;
        for (Integer p : prices) total += p;
        System.out.println("Tổng: " + total);
    }
}
```

<details>
<summary>Lời giải</summary>

Tham số `List` là raw type nên trình biên dịch không kiểm tra gì, chỉ cảnh báo `unchecked`. Chuỗi lọt vào `List<Integer>`, và lỗi `ClassCastException` nổ ra ở nơi **đọc**. Khai báo `List<Integer>` thì dòng `add("20_000")` lỗi biên dịch ngay.

```java
static void addDefaults(List<Integer> prices) {
    prices.add(10_000);
    prices.add(20_000);
}
```
</details>

### 3. Tự viết

Viết `Result<T>` chứa kết quả hoặc thông báo lỗi. `map` chỉ biến đổi khi thành công, `flatMap` nối với một bước có thể thất bại.

```java title="ResultDemo.java"
import java.util.function.Function;

public class ResultDemo {
    record Result<T>(T value, String error) {
        static <T> Result<T> ok(T value) { return new Result<>(value, null); }
        static <T> Result<T> fail(String error) { return new Result<>(null, error); }

        <R> Result<R> map(Function<T, R> f) { return fail("TODO"); }
        <R> Result<R> flatMap(Function<T, Result<R>> f) { return fail("TODO"); }
        T orElse(T other) { return other; }    // TODO
    }

    static Result<Integer> parse(String s) {
        return s.matches("\\d{1,9}") ? Result.ok(Integer.parseInt(s)) : Result.fail("không phải số: " + s);
    }

    static Result<Integer> half(int n) {
        return n % 2 == 0 ? Result.ok(n / 2) : Result.fail("số lẻ: " + n);
    }

    public static void main(String[] args) {
        check("map khi thành công", Result.ok("<12>"), parse("12").map(n -> "<" + n + ">"));
        check("map giữ nguyên lỗi", Result.fail("không phải số: x"), parse("x").map(n -> n + 1));
        check("flatMap thành công", Result.ok(6), parse("12").flatMap(ResultDemo::half));
        check("flatMap thất bại ở bước hai", Result.fail("số lẻ: 7"), parse("7").flatMap(ResultDemo::half));
        check("orElse khi thành công", 12, parse("12").orElse(0));
        check("orElse khi lỗi", 0, parse("x").orElse(0));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `map` có tham số kiểu riêng là `<R>`, vì kết quả có thể khác kiểu ban đầu.
- `flatMap` không bọc thêm lớp `Result`, vì hàm truyền vào đã trả về `Result`.
</details>

<details>
<summary>Lời giải</summary>

`Optional` và `CompletableFuture` cũng có cặp này: `map`/`flatMap`, và `thenApply`/`thenCompose`.

```java
<R> Result<R> map(Function<T, R> f) {
    return error == null ? ok(f.apply(value)) : fail(error);
}
<R> Result<R> flatMap(Function<T, Result<R>> f) {
    return error == null ? f.apply(value) : fail(error);
}
T orElse(T other) { return error == null ? value : other; }
```
</details>

## Tóm tắt 30 giây

> Generics đưa thông tin kiểu vào code để trình biên dịch kiểm tra, nhờ đó lỗi được phát hiện lúc biên dịch thay vì `ClassCastException` lúc chạy, và không cần ép kiểu. Có thể khai báo tham số kiểu cho class, interface hoặc riêng cho method (đặt `<T>` trước kiểu trả về). Bounded type như `<T extends Comparable<T>>` cho phép gọi method của kiểu giới hạn. Không dùng kiểu nguyên thủy hay raw type, và tham số kiểu của class không dùng được trong thành phần static.

## Nguồn tham khảo

- [Jenkov: Java Generics Tutorial](https://jenkov.com/tutorials/java-generics/index.html)
- [Jenkov: Java Generic Classes](https://jenkov.com/tutorials/java-generics/classes.html)
- [Jenkov: Java Generic Methods](https://jenkov.com/tutorials/java-generics/methods.html)
- [Jenkov: Class Objects as Type Literals](https://jenkov.com/tutorials/java-generics/class-objects-as-type-literals.html)
- [Jenkov: Implementing the Iterable Interface](https://jenkov.com/tutorials/java-generics/implementing-iterable.html)

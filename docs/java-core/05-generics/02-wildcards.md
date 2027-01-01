---
title: Wildcard và nguyên tắc PECS
sidebar_label: Wildcard và PECS
description: Generics là invariant, so sánh với mảng covariant, wildcard ?, ? extends, ? super, nguyên tắc PECS và cách đọc chữ ký method trong thư viện chuẩn.
tags: [generics]
---

## Câu hỏi tự hỏi

- `Integer` là lớp con của `Number`. Vậy `List<Integer>` có phải là lớp con của `List<Number>` không?
- `List<? extends Number>` và `List<? super Integer>` khác nhau thế nào?
- PECS là gì?
- Tại sao `Collections.sort` nhận `Comparator<? super T>`?

## Vấn đề: generics là invariant

`Integer` là `Number`, nhưng **`List<Integer>` không phải là `List<Number>`**. Nếu được phép, điều sau sẽ xảy ra:

```java
List<Integer> ints = new ArrayList<>();
List<Number> nums = ints;   // giả sử được phép
nums.add(3.14);             // Double cũng là Number, nên add được
Integer x = ints.get(0);    // 💥 lấy ra một Double từ List<Integer>
```

Để ngăn điều này, generics là **invariant** (bất biến): `List<A>` và `List<B>` không có quan hệ cha con nào, dù `A` và `B` có.

So sánh với **mảng**, vốn là **covariant** (hiệp biến): `Integer[]` là lớp con của `Number[]`. Vì vậy lỗi trên **biên dịch được** với mảng, và chỉ bị phát hiện lúc chạy:

```java
Number[] nums = new Integer[1];
nums[0] = 3.14;             // ArrayStoreException lúc CHẠY
```

Generics chọn cách an toàn hơn: chặn ngay lúc biên dịch.

## Nhưng invariant thì khó tái sử dụng code

```java
static double sum(List<Number> list) { ... }
sum(List.of(1, 2, 3));      // LỖI: List<Integer> không phải List<Number>
```

**Wildcard** (`?`) giải quyết chuyện này bằng cách nói "một kiểu nào đó mà tôi không cần biết chính xác".

## 3 loại wildcard

| Khai báo | Nghĩa là | Đọc ra được kiểu gì | Ghi vào được gì |
|---|---|---|---|
| `List<?>` | List của **một kiểu nào đó** | `Object` | Chỉ `null` |
| `List<? extends Number>` | List của `Number` **hoặc lớp con** | `Number` | Chỉ `null` |
| `List<? super Integer>` | List của `Integer` **hoặc lớp cha** | `Object` | `Integer` (và lớp con của nó) |

### `? extends T`: chỉ đọc (producer)

```java
static double sum(List<? extends Number> list) {
    double total = 0;
    for (Number n : list) total += n.doubleValue(); // đọc ra chắc chắn là Number
    return total;
}
sum(List.of(1, 2));        // List<Integer>: OK
sum(List.of(1.5, 2.5));    // List<Double>: OK
```

Tại sao **không ghi** được? Vì list thật có thể là `List<Integer>` hoặc `List<Double>`. Trình biên dịch không biết, nên không cho bạn thêm `Integer` hay `Double` nào cả.

### `? super T`: chỉ ghi (consumer)

```java
static void fill(List<? super Integer> list) {
    for (int i = 0; i < 3; i++) list.add(i);  // list là List<Integer>, List<Number> hoặc List<Object>: đều chứa được Integer
}
```

Tại sao **đọc ra chỉ được `Object`**? Vì list thật có thể là `List<Object>` chứa bất kỳ thứ gì.

## Nguyên tắc PECS

> **P**roducer **E**xtends, **C**onsumer **S**uper

Đây là quy tắc Joshua Bloch đưa ra trong *Effective Java*:
- Tham số **cung cấp** dữ liệu cho method (method **đọc** từ nó): dùng `? extends T`.
- Tham số **nhận** dữ liệu từ method (method **ghi** vào nó): dùng `? super T`.
- Vừa đọc vừa ghi: dùng đúng kiểu `T`, không dùng wildcard.

Ví dụ kinh điển là chữ ký của `Collections.copy`:

```java
public static <T> void copy(List<? super T> dest, List<? extends T> src)
//                              ^ consumer: ghi vào     ^ producer: đọc ra
```

```java title="WildcardDemo.java"
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class WildcardDemo {
    static class Animal {
        final String name;
        Animal(String name) { this.name = name; }
        @Override public String toString() { return name; }
    }
    static class Dog extends Animal { Dog(String n) { super(n); } }

    // Producer: chỉ đọc từ src → ? extends
    // Consumer: chỉ ghi vào dest → ? super
    static <T> void copy(List<? extends T> src, List<? super T> dest) {
        for (T item : src) dest.add(item);
    }

    static double sum(List<? extends Number> numbers) {
        double total = 0;
        for (Number n : numbers) total += n.doubleValue();
        return total;
    }

    static void printAll(List<?> list) {           // chỉ cần đọc như Object
        System.out.println(list.size() + " phần tử: " + list);
    }

    public static void main(String[] args) {
        List<Dog> dogs = List.of(new Dog("Mực"), new Dog("Vàng"));
        List<Animal> animals = new ArrayList<>();
        List<Object> objects = new ArrayList<>();

        copy(dogs, animals);   // T = Dog: List<Dog> là producer, List<Animal> là consumer
        copy(dogs, objects);   // List<Object> cũng nhận được Dog
        printAll(animals);
        printAll(objects);

        System.out.println(sum(List.of(1, 2, 3)));      // 6.0
        System.out.println(sum(List.of(1.5, 2.5)));     // 4.0

        // Comparator<? super T>: một Comparator cho Animal sắp xếp được cả list Dog
        Comparator<Animal> byName = Comparator.comparing(a -> a.name);
        List<Dog> sorted = new ArrayList<>(dogs);
        sorted.sort(byName);                            // List<Dog>.sort nhận Comparator<? super Dog>
        System.out.println(sorted);
    }
}
```

Đây chính là lý do `List.sort` nhận `Comparator<? super E>`: comparator chính là **consumer**, nó nhận các phần tử để so sánh. Một comparator biết so sánh `Animal` thì cũng so sánh được mọi `Dog`.

## Khi nào dùng wildcard, khi nào dùng tham số kiểu?

```java
static void printAll(List<?> list)        // ✅ không cần biết kiểu cụ thể
static <T> void printAll(List<T> list)    // cũng đúng, nhưng thừa

static <T> void swap(List<T> list, int i, int j) // ✅ cần T: lấy ra rồi đặt lại vào cùng list
```

- Dùng **tham số kiểu `T`** khi kiểu đó cần xuất hiện **nhiều lần** để liên kết các tham số hoặc kiểu trả về với nhau.
- Dùng **wildcard** khi kiểu chỉ xuất hiện **một lần** và bạn không quan tâm nó là gì.
- **Không dùng wildcard cho kiểu trả về**: `List<? extends Number> getNumbers()` bắt bên gọi phải xử lý wildcard, rất khó dùng.

## Tự kiểm tra

<details>
<summary>Cho List&lt;? extends Number&gt; list = new ArrayList&lt;Integer&gt;(); thì list.add(1) có biên dịch được không?</summary>

Không. Trình biên dịch chỉ biết list chứa "một kiểu con nào đó của `Number`", có thể là `Double`, nên không cho thêm `Integer`. Chỉ `list.add(null)` là hợp lệ.
</details>

<details>
<summary>Tại sao List&lt;?&gt; khác raw type List?</summary>

`List<?>` vẫn được kiểm tra kiểu: bạn không thể thêm phần tử nào (trừ `null`) vào nó, vì kiểu thật không biết. Raw type `List` thì tắt kiểm tra, cho thêm bất cứ thứ gì và có thể gây `ClassCastException` sau này.
</details>

<details>
<summary>Đọc chữ ký: static &lt;T extends Comparable&lt;? super T&gt;&gt; void sort(List&lt;T&gt; list). Tại sao lại có ? super T?</summary>

Để sắp xếp được những class mà chỉ **lớp cha** của nó cài đặt `Comparable`. Ví dụ `java.sql.Timestamp` kế thừa `Date`, và `Date` cài đặt `Comparable<Date>` chứ không phải `Comparable<Timestamp>`. Nếu chỉ viết `T extends Comparable<T>`, list `Timestamp` sẽ không sắp xếp được.
</details>

## Thực hành

### 1. Đoán kết quả

Những dòng nào **không** biên dịch được?

```java title="WildcardPredict.java"
import java.util.ArrayList;
import java.util.List;

public class WildcardPredict {
    void test(List<? extends Number> out, List<? super Integer> in, List<?> any) {
        Number a = out.get(0);                          // (1)
        out.add(5);                                     // (2)
        in.add(5);                                      // (3)
        Integer b = in.get(0);                          // (4)
        Object c = in.get(0);                           // (5)
        any.add("x");                                   // (6)
        int size = any.size();                          // (7)
        List<Number> d = new ArrayList<Integer>();      // (8)
        List<? extends Number> e = new ArrayList<Integer>(); // (9)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

Bốn dòng lỗi là (2), (4), (6) và (8). Đây là các lỗi `javac` báo:

```text
WildcardPredict.java:7: error: incompatible types: int cannot be converted to CAP#1
WildcardPredict.java:9: error: incompatible types: CAP#1 cannot be converted to Integer
WildcardPredict.java:11: error: incompatible types: String cannot be converted to CAP#1
WildcardPredict.java:13: error: incompatible types: ArrayList<Integer> cannot be converted to List<Number>
```

- (2) `out` có thể là `List<Double>`, nên không thêm `Integer` vào được.
- (4) `in` có thể là `List<Object>`, nên lấy ra chỉ chắc chắn là `Object`, như dòng (5).
- (6) Không biết kiểu phần tử thì không thêm được gì, trừ `null`.
- (8) Generics là invariant: `List<Integer>` không phải `List<Number>`. (9) Wildcard mở ra khả năng đó.
</details>

### 2. Sửa lỗi

`addAll` không nhận danh sách `Integer` và không ghi được vào `List<Object>`. Sửa chữ ký, không sửa `main`.

```java title="AddAllBug.java"
import java.util.ArrayList;
import java.util.List;

public class AddAllBug {
    static void addAll(List<Number> source, List<Number> target) {
        for (Number n : source) target.add(n);
    }

    public static void main(String[] args) {
        List<Object> all = new ArrayList<>();
        addAll(List.of(1, 2), all);
        List<Double> prices = List.of(3.5);
        addAll(prices, all);
        System.out.println(all);
    }
}
```

<details>
<summary>Lời giải</summary>

`source` chỉ để đọc nên là **P**roducer: `extends`. `target` chỉ để ghi nên là **C**onsumer: `super`. Thân method không đổi.

```java
static void addAll(List<? extends Number> source, List<? super Number> target) {
    for (Number n : source) target.add(n);
}
```
</details>

### 3. Tự viết

Viết `mergeSorted` trộn hai danh sách đã sắp xếp thành một. Chữ ký phải đủ rộng để `main` biên dịch được.

```java title="MergeSorted.java"
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class MergeSorted {
    record Animal(String name) { }

    // TODO: nới lỏng ba tham số bằng wildcard, rồi viết thân method
    static <T> List<T> mergeSorted(List<? extends T> a, List<? extends T> b, Comparator<? super T> cmp) {
        return new ArrayList<>();
    }

    public static void main(String[] args) {
        List<Integer> ints = List.of(1, 4, 9);
        List<Double> doubles = List.of(2.5, 4.0);
        List<Number> numbers = mergeSorted(ints, doubles, Comparator.comparingDouble(Number::doubleValue));
        check("trộn Integer và Double", "[1, 2.5, 4, 4.0, 9]", numbers.toString());

        Comparator<Object> byText = Comparator.comparing(Object::toString);
        List<Animal> animals = mergeSorted(List.of(new Animal("a"), new Animal("c")),
                List.of(new Animal("b")), byText);
        check("dùng Comparator<Object> cho Animal", 3, animals.size());
        check("một bên rỗng", List.of(1, 4, 9), mergeSorted(ints, List.<Integer>of(), Comparator.naturalOrder()));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Hai chỉ số, mỗi lần lấy phần tử nhỏ hơn. Khi một bên hết thì chép nốt bên kia.
- Dùng `<= 0` để phần tử của `a` đứng trước khi bằng nhau.
</details>

<details>
<summary>Lời giải</summary>

Hai danh sách là nguồn đọc nên dùng `? extends T`. Comparator **nhận vào** các `T` nên là consumer: `? super T`. `List.sort` trong JDK cũng khai báo `Comparator<? super E>`.

```java
static <T> List<T> mergeSorted(List<? extends T> a, List<? extends T> b, Comparator<? super T> cmp) {
    List<T> result = new ArrayList<>(a.size() + b.size());
    int i = 0, j = 0;
    while (i < a.size() && j < b.size()) {
        if (cmp.compare(a.get(i), b.get(j)) <= 0) result.add(a.get(i++));
        else result.add(b.get(j++));
    }
    while (i < a.size()) result.add(a.get(i++));
    while (j < b.size()) result.add(b.get(j++));
    return result;
}
```
</details>

## Tóm tắt 30 giây

> Generics là invariant: `List<Integer>` không phải `List<Number>`, để tránh thêm nhầm kiểu vào list. Mảng thì ngược lại, covariant, nên lỗi chỉ lộ ra lúc chạy với `ArrayStoreException`. Wildcard nới lỏng điều này: `? extends T` để đọc (producer), `? super T` để ghi (consumer). Đó là nguyên tắc PECS, giải thích chữ ký của `Collections.copy` và `List.sort`. Không dùng wildcard cho kiểu trả về.

## Nguồn tham khảo

- [Jenkov: Java Generic's Wildcards](https://jenkov.com/tutorials/java-generics/wildcards.html)

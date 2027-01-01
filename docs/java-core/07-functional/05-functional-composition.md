---
title: Functional composition
description: Ghép các hàm nhỏ thành hàm lớn, Predicate and/or/negate, Function andThen và compose, gộp danh sách quy tắc bằng reduce.
tags: [functional]
---

## Câu hỏi tự hỏi

- Functional composition là gì?
- `Function.andThen` và `Function.compose` khác nhau thế nào?
- Làm sao kết hợp nhiều điều kiện kiểm tra thành một?

## Bản chất: ghép hàm nhỏ thành hàm lớn

**Functional composition** là việc **ghép các hàm nhỏ**, mỗi hàm làm một việc, thành một hàm lớn hơn. Kết quả của hàm này trở thành đầu vào của hàm kia. Giống như nối các đoạn ống nước: mỗi đoạn đơn giản, dễ kiểm tra, và có thể lắp lại theo nhiều cách.

Java hỗ trợ composition qua các **default method** có sẵn trong functional interface. Chính các method này là higher-order function: chúng nhận hàm và trả về hàm mới.

## Ghép Predicate: `and`, `or`, `negate`

| Method | Kết quả |
|---|---|
| `p1.and(p2)` | Đúng khi **cả hai** đúng (ngắn mạch như `&&`) |
| `p1.or(p2)` | Đúng khi **ít nhất một** đúng (ngắn mạch như `\|\|`) |
| `p.negate()` | Đảo ngược |
| `Predicate.not(p)` (Java 11+) | Đảo ngược, tiện dùng với method reference: `filter(Predicate.not(String::isBlank))` |
| `Predicate.isEqual(x)` | Đúng khi bằng `x` |

## Ghép Function: `andThen` và `compose`

```
f.andThen(g)   =  x -> g(f(x))    chạy f TRƯỚC, rồi tới g  (đọc từ trái sang phải)
f.compose(g)   =  x -> f(g(x))    chạy g TRƯỚC, rồi tới f  (giống ký hiệu toán học f ∘ g)
```

`andThen` dễ đọc hơn vì thứ tự viết trùng với thứ tự chạy, nên thường được dùng nhiều hơn. `Consumer` cũng có `andThen` để chạy lần lượt hai consumer.

## Ví dụ

```java title="CompositionDemo.java"
import java.util.List;
import java.util.function.Function;
import java.util.function.Predicate;

public class CompositionDemo {
    record User(String name, int age, String email, boolean active) {}

    public static void main(String[] args) {
        // Function: andThen và compose
        Function<Integer, Integer> plus2 = x -> x + 2;
        Function<Integer, Integer> times3 = x -> x * 3;
        System.out.println(plus2.andThen(times3).apply(1));  // (1 + 2) * 3 = 9
        System.out.println(plus2.compose(times3).apply(1));  // (1 * 3) + 2 = 5

        // Pipeline làm sạch chuỗi: mỗi bước là một hàm nhỏ dùng lại được
        Function<String, String> trim = String::strip;
        Function<String, String> lower = String::toLowerCase;
        Function<String, String> collapseSpaces = s -> s.replaceAll("\\s+", " ");
        Function<String, String> normalize = trim.andThen(lower).andThen(collapseSpaces);
        System.out.println("[" + normalize.apply("   Xin   CHÀO    Java  ") + "]"); // [xin chào java]

        // Predicate: ghép điều kiện
        Predicate<User> isAdult = u -> u.age() >= 18;
        Predicate<User> isActive = User::active;
        Predicate<User> hasCompanyEmail = u -> u.email().endsWith("@company.com");
        Predicate<User> canAccess = isAdult.and(isActive).and(hasCompanyEmail.or(u -> u.name().equals("admin")));

        List<User> users = List.of(
                new User("An", 25, "an@company.com", true),
                new User("Bình", 16, "binh@company.com", true),
                new User("admin", 30, "root@gmail.com", true),
                new User("Châu", 40, "chau@company.com", false));
        System.out.println(users.stream().filter(canAccess).map(User::name).toList()); // [An, admin]
        System.out.println(users.stream().filter(Predicate.not(isActive)).map(User::name).toList()); // [Châu]

        // Gộp một danh sách quy tắc (có thể đọc từ cấu hình) thành MỘT predicate
        List<Predicate<String>> passwordRules = List.of(
                p -> p.length() >= 8,
                p -> p.chars().anyMatch(Character::isDigit),
                p -> p.chars().anyMatch(Character::isUpperCase));
        Predicate<String> strongPassword = passwordRules.stream().reduce(x -> true, Predicate::and);
        System.out.println(strongPassword.test("abc"));       // false
        System.out.println(strongPassword.test("Secret123")); // true
    }
}
```

Dòng `reduce(x -> true, Predicate::and)` là một mẫu rất hữu ích: bắt đầu từ predicate "luôn đúng", rồi lần lượt `and` thêm từng quy tắc. Thêm quy tắc mới chỉ cần thêm một phần tử vào list.

## Composition ở những nơi khác

- **`Comparator`**: `comparing(A).thenComparing(B).reversed()` (xem bài Comparable và Comparator).
- **Stream**: mỗi `filter`, `map` nối vào pipeline cũng là một dạng ghép hàm.
- **`Optional`**: `optional.map(f).map(g).orElse(x)`.
- **`CompletableFuture`**: `thenApply(f).thenCompose(g)`.

:::tip[Áp dụng thực tế]
Composition giúp viết các quy tắc nghiệp vụ (kiểm tra quyền, lọc dữ liệu, tính giá, khuyến mãi) dưới dạng nhiều hàm nhỏ có tên rõ nghĩa, dễ test riêng từng cái, rồi ghép lại theo cấu hình. Đặt tên cho từng predicate (`isAdult`, `isActive`) cũng làm code dễ đọc hơn hẳn một biểu thức `if` dài.
:::

## Tự kiểm tra

<details>
<summary>f.andThen(g).apply(x) và g.compose(f).apply(x) có giống nhau không?</summary>

Giống nhau. Cả hai đều tính `g(f(x))`: chạy `f` trước rồi tới `g`.
</details>

<details>
<summary>Trong canAccess ở ví dụ trên, nếu isAdult trả về false thì isActive có được gọi không?</summary>

Không. `and` của `Predicate` ngắn mạch giống `&&`: vế trái sai thì không cần tính vế phải.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="ComposePredict.java"
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.UnaryOperator;

public class ComposePredict {
    static Predicate<Integer> log(String name, Predicate<Integer> p) {
        return x -> { System.out.print(name + " "); return p.test(x); };
    }

    public static void main(String[] args) {
        Function<String, String> a = s -> s + "A";
        Function<String, String> b = s -> s + "B";
        Function<String, String> c = s -> s + "C";
        System.out.println(a.andThen(b).andThen(c).apply("-"));       // (1)
        System.out.println(a.compose(b).compose(c).apply("-"));       // (2)
        System.out.println(a.andThen(b.compose(c)).apply("-"));       // (3)
        a.andThen(b);
        System.out.println(a.apply("-"));                             // (4)
        Predicate<Integer> even = log("chẵn", x -> x % 2 == 0);
        Predicate<Integer> big = log("lớn", x -> x > 10);
        System.out.println(even.and(big).test(3));                    // (5)
        System.out.println(even.or(big).negate().test(3));            // (6)
        System.out.println(UnaryOperator.<String>identity().andThen(a).apply("x")); // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
-ABC
-CBA
-ACB
-A
chẵn false
chẵn lớn true
xA
```

- (1) `andThen` đọc xuôi: a, b, c.
- (2) `compose` là "chạy trước": `a.compose(b)` chạy b rồi a. Thêm `compose(c)` thì c chạy đầu tiên.
- (3) Chạy a trước, rồi tới cụm `b.compose(c)`, trong đó c chạy trước b.
- (4) `andThen` trả về hàm **mới**, không sửa `a`.
- (5) Ngắn mạch: `even` sai nên `big` không được gọi. (6) Với `or` thì phải gọi cả hai, rồi mới đảo kết quả.
</details>

### 2. Sửa lỗi

Cửa hàng quy định: giảm 10% trước, rồi cộng phí giao 20.000. Kết quả đang sai.

```java title="PricePipeline.java"
import java.util.function.Function;

public class PricePipeline {
    public static void main(String[] args) {
        Function<Integer, Integer> discount = p -> p * 90 / 100;
        Function<Integer, Integer> shipping = p -> p + 20_000;
        Function<Integer, Integer> finalPrice = discount.compose(shipping);
        System.out.println(finalPrice.apply(100_000) + " (mong đợi 110000)");
    }
}
```

<details>
<summary>Lời giải</summary>

`discount.compose(shipping)` chạy `shipping` trước, nên phí giao hàng cũng bị giảm 10%. Khi các bước không đổi chỗ được cho nhau, nên dùng thống nhất `andThen` để đọc từ trái sang phải đúng thứ tự chạy.

```java
Function<Integer, Integer> finalPrice = discount.andThen(shipping);
```
</details>

### 3. Tự viết

Viết `pipeline` ghép một danh sách bước xử lý chuỗi thành một hàm, và `allOf` ghép danh sách điều kiện thành một. Danh sách rỗng cũng phải dùng được.

```java title="PipelineDemo.java"
import java.util.List;
import java.util.function.Function;
import java.util.function.Predicate;

public class PipelineDemo {
    static <T> Function<T, T> pipeline(List<Function<T, T>> steps) { return x -> null; }     // TODO
    static <T> Predicate<T> allOf(List<Predicate<T>> rules) { return x -> false; }           // TODO

    public static void main(String[] args) {
        Function<String, String> slug = pipeline(List.of(
                String::strip,
                String::toLowerCase,
                s -> s.replaceAll("[^a-z0-9]+", "-"),
                s -> s.replaceAll("^-|-$", "")));
        check("tạo slug", "java-core-2026", slug.apply("  Java Core: 2026! "));
        check("chỉ có ký tự đặc biệt", "", slug.apply(" !!! "));
        check("không có bước nào thì giữ nguyên", "Abc", PipelineDemo.<String>pipeline(List.of()).apply("Abc"));

        Predicate<Integer> valid = allOf(List.of(x -> x > 0, x -> x < 100, x -> x % 5 == 0));
        check("thỏa mọi điều kiện", true, valid.test(50));
        check("sai một điều kiện", false, valid.test(51));
        check("không có điều kiện nào", true, PipelineDemo.<Integer>allOf(List.of()).test(-1));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `reduce(giá trị khởi đầu, cách ghép)`. Giá trị khởi đầu của hàm là "không làm gì", của điều kiện là "luôn đúng".
</details>

<details>
<summary>Lời giải</summary>

Giá trị khởi đầu chính là kết quả khi danh sách rỗng. Chọn đúng nó thì không cần viết `if (list.isEmpty())`.

```java
static <T> Function<T, T> pipeline(List<Function<T, T>> steps) {
    return steps.stream().reduce(Function.identity(), Function::andThen);
}
static <T> Predicate<T> allOf(List<Predicate<T>> rules) {
    return rules.stream().reduce(x -> true, Predicate::and);
}
```
</details>

## Tóm tắt 30 giây

> Functional composition là ghép các hàm nhỏ thành hàm lớn, kết quả hàm trước làm đầu vào hàm sau. Java hỗ trợ qua default method: `Predicate` có `and`, `or`, `negate`, `Predicate.not`. `Function` có `andThen` (chạy hàm hiện tại trước) và `compose` (chạy hàm truyền vào trước). Có thể gộp cả một danh sách quy tắc thành một predicate bằng `reduce(x -> true, Predicate::and)`.

## Nguồn tham khảo

- [Jenkov: Java Functional Composition](https://jenkov.com/tutorials/java-functional-programming/functional-composition.html)

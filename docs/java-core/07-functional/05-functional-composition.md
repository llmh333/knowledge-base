---
title: Functional composition
description: Ghép các hàm nhỏ thành hàm lớn, Predicate and/or/negate, Function andThen và compose, gộp danh sách quy tắc bằng reduce.
tags: [functional, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

## Tóm tắt 30 giây

> Functional composition là ghép các hàm nhỏ thành hàm lớn, kết quả hàm trước làm đầu vào hàm sau. Java hỗ trợ qua default method: `Predicate` có `and`, `or`, `negate`, `Predicate.not`. `Function` có `andThen` (chạy hàm hiện tại trước) và `compose` (chạy hàm truyền vào trước). Có thể gộp cả một danh sách quy tắc thành một predicate bằng `reduce(x -> true, Predicate::and)`.

## Nguồn tham khảo

- [Jenkov: Java Functional Composition](https://jenkov.com/tutorials/java-functional-programming/functional-composition.html)

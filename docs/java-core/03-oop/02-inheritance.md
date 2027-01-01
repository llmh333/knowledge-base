---
title: Tính kế thừa (Inheritance)
sidebar_label: Kế thừa
description: Quan hệ is-a, những gì được kế thừa, đơn kế thừa, upcasting và downcasting, override, super, composition over inheritance.
tags: [oop]
---

## Câu hỏi tự hỏi

- Kế thừa là gì? Lớp con kế thừa những gì từ lớp cha?
- Tại sao Java không hỗ trợ đa kế thừa class?
- Overriding khác overloading thế nào?
- "Composition over inheritance" nghĩa là gì?

## Bản chất: quan hệ "is-a"

Kế thừa cho phép một class (lớp con) **dùng lại** field và method của class khác (lớp cha), rồi **mở rộng** hoặc **thay đổi** hành vi. Kế thừa chỉ đúng khi giữa hai class có quan hệ **"is-a"** (là một): `Dog` **là một** `Animal`, `SavingsAccount` **là một** `Account`.

```java
public class Animal {
    protected String name;
    public Animal(String name) { this.name = name; }
    public String sound() { return "..."; }
}

public class Dog extends Animal {
    public Dog(String name) { super(name); }        // gọi constructor lớp cha
    @Override public String sound() { return "Gâu"; } // thay đổi hành vi
    public void fetch() { ... }                       // mở rộng thêm hành vi mới
}
```

### Lớp con kế thừa những gì?

| Thành phần của lớp cha | Lớp con có dùng được không |
|---|---|
| Field, method `public` / `protected` | ✅ |
| Field, method default | ✅ nếu cùng package |
| Field, method `private` | ❌ Không truy cập trực tiếp được (dù vẫn có mặt trong object) |
| Constructor | ❌ **Không kế thừa**, chỉ gọi được qua `super(...)` |
| Method `static` | Dùng được, nhưng chỉ bị **che** (hide), không override được |

### Đơn kế thừa

Một class chỉ được `extends` **một** class. Lý do là **vấn đề kim cương** (diamond problem): nếu `C` kế thừa cả `A` và `B`, và cả hai cùng có method `run()` với cách cài đặt khác nhau, thì `C.run()` nên gọi bản nào? Java tránh hẳn vấn đề này với class. Một class vẫn **cài đặt được nhiều interface**. Từ Java 8, nếu hai interface có default method trùng nhau, lớp cài đặt **bắt buộc phải override** để tự quyết định.

## Override: thay đổi hành vi của lớp cha

```java title="InheritanceDemo.java"
public class InheritanceDemo {
    static class Account {
        protected long balance;
        Account(long balance) { this.balance = balance; }
        long fee() { return 1_000; }
        String describe() { return getClass().getSimpleName() + " phí " + fee(); }
    }

    static class VipAccount extends Account {
        VipAccount(long balance) { super(balance); }
        @Override
        long fee() { return 0; }                          // override: hành vi riêng
        @Override
        String describe() { return "[VIP] " + super.describe(); } // dùng lại logic lớp cha
    }

    public static void main(String[] args) {
        Account a = new VipAccount(100);    // upcasting: tự động, luôn an toàn
        System.out.println(a.describe());   // [VIP] VipAccount phí 0

        if (a instanceof VipAccount vip) {  // downcasting: phải kiểm tra trước
            System.out.println("Là VIP, số dư " + vip.balance);
        }

        Account normal = new Account(50);
        try {
            VipAccount wrong = (VipAccount) normal;  // object thật không phải VipAccount
        } catch (ClassCastException e) {
            System.out.println("ClassCastException");
        }
    }
}
```

Để ý `describe()` của lớp cha gọi `fee()`, và kết quả là `0` chứ không phải `1000`. Method được gọi là của **object thật** (`VipAccount`), không phụ thuộc vào code đó viết ở class nào. Đây chính là đa hình (xem bài tiếp theo).

### Quy tắc override

1. Cùng tên, cùng danh sách tham số.
2. Kiểu trả về giống hệt, hoặc là kiểu con (covariant return type).
3. **Không được giảm** mức truy cập.
4. **Không được ném thêm** checked exception mới hoặc rộng hơn so với method của lớp cha.
5. Không override được method `final`, `static`, `private`.

| | Overloading | Overriding |
|---|---|---|
| Ở đâu | Cùng class (hoặc lớp con) | Lớp con so với lớp cha |
| Chữ ký | **Khác** danh sách tham số | **Giống** hệt |
| Quyết định lúc | **Biên dịch** (dựa vào kiểu khai báo) | **Chạy** (dựa vào kiểu thật của object) |
| Thuộc loại đa hình | Compile-time | Runtime |

## Composition over inheritance

Kế thừa tạo ra **liên kết rất chặt**: lớp con phụ thuộc vào chi tiết cài đặt của lớp cha. Lớp cha đổi cách cài đặt có thể làm hỏng lớp con mà không ai nhận ra. Vấn đề này gọi là "fragile base class".

Ví dụ kinh điển trong *Effective Java*: kế thừa `HashSet` để đếm số phần tử đã thêm vào.

```java
class CountingSet<E> extends HashSet<E> {
    int added = 0;
    @Override public boolean add(E e) { added++; return super.add(e); }
    @Override public boolean addAll(Collection<? extends E> c) { added += c.size(); return super.addAll(c); }
}
// set.addAll(List.of("a", "b", "c")) → added = 6, không phải 3!
// Vì bên trong, HashSet.addAll gọi lại add() cho từng phần tử
```

Cách làm tốt hơn là **composition** (quan hệ "has-a"): giữ một object `Set` bên trong và chuyển tiếp lời gọi tới nó. Class không còn phụ thuộc vào cách `HashSet` cài đặt bên trong nữa.

:::tip[Khi nào dùng kế thừa?]
Chỉ kế thừa khi thật sự có quan hệ "is-a" **và** lớp cha được thiết kế để kế thừa (có tài liệu mô tả rõ method nào gọi method nào). Muốn **dùng lại code** thì ưu tiên composition. Spring cũng hướng bạn theo cách này: service **chứa** repository (inject vào), chứ không kế thừa repository.
:::

## Tự kiểm tra

<details>
<summary>Lớp cha có field name, lớp con khai báo thêm một field cũng tên name. Chuyện gì xảy ra?</summary>

Object có **hai** field riêng biệt. Field không có đa hình: truy cập field nào phụ thuộc vào **kiểu khai báo** của biến. Đây gọi là field hiding, nên tránh vì rất dễ gây nhầm lẫn.
</details>

<details>
<summary>Gọi một method có thể bị override từ constructor của lớp cha thì có vấn đề gì?</summary>

Khi constructor lớp cha chạy, phần của lớp con **chưa được khởi tạo**. Nếu lớp con override method đó và dùng field của mình, nó sẽ thấy giá trị mặc định (`null`, `0`), dễ gây `NullPointerException`. Không nên gọi method có thể override trong constructor.
</details>

<details>
<summary>Mọi class trong Java đều kế thừa từ đâu?</summary>

Từ `java.lang.Object`, kể cả khi không viết `extends`. Vì vậy object nào cũng có `equals`, `hashCode`, `toString`, `getClass`, `wait`/`notify`...
</details>

## Thực hành

### 1. Đoán kết quả



```java title="InheritPredict.java"
public class InheritPredict {
    static class Parent {
        String name = "cha";
        Parent() { System.out.println("Parent " + describe()); }
        String describe() { return "P"; }
        static String kind() { return "static cha"; }
    }
    static class Child extends Parent {
        String name = "con";
        private final int size;
        private String tag = "xong";
        Child(int size) {
            super();
            this.size = size;
            System.out.println("Child " + describe());
        }
        @Override String describe() { return "C" + size + tag; }
        static String kind() { return "static con"; }
    }

    public static void main(String[] args) {
        Parent p = new Child(5);                        // (1)
        System.out.println(p.name);                     // (2)
        System.out.println(((Child) p).name);           // (3)
        System.out.println(p.describe());               // (4)
        System.out.println(Parent.kind() + ", " + Child.kind()); // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
Parent C0null
Child C5xong
cha
con
C5xong
static cha, static con
```

- (1) Constructor của `Parent` chạy trước và gọi `describe()` đã bị override, lúc `size` và `tag` **chưa được gán**. Vì vậy ra `C0null`. Đừng gọi method có thể bị override trong constructor.
- (2), (3) Field không có đa hình, được chọn theo kiểu khai báo của biến.
- (4) Method thì theo object thật.
- (5) Method `static` chỉ bị che, không bị override.
</details>

### 2. Sửa lỗi

Set này đếm số lần thêm phần tử, nhưng thêm 3 phần tử lại báo 6.

```java title="CountingSet.java"
import java.util.Collection;
import java.util.HashSet;
import java.util.List;

public class CountingSet<E> extends HashSet<E> {
    private int added = 0;

    @Override public boolean add(E e) {
        added++;
        return super.add(e);
    }
    @Override public boolean addAll(Collection<? extends E> c) {
        added += c.size();
        return super.addAll(c);
    }

    public static void main(String[] args) {
        CountingSet<String> s = new CountingSet<>();
        s.addAll(List.of("a", "b", "c"));
        System.out.println("Đã thêm: " + s.added + " (mong đợi 3)");
    }
}
```

<details>
<summary>Lời giải</summary>

`HashSet.addAll` gọi `add` cho từng phần tử, mà `add` đã bị override nên mỗi phần tử bị đếm hai lần.

Xóa `addAll` thì ra kết quả đúng, nhưng giờ class phụ thuộc vào việc lớp cha **cài đặt bên trong** thế nào. Nếu JDK đổi cách làm, class sẽ sai trở lại. Bài tiếp theo sửa tận gốc.

```java
// Không override addAll: bản của lớp cha gọi lại add() cho từng phần tử
```
</details>

### 3. Tự viết

Viết lại `CountingSet` bằng **composition**: giữ một `Set` bên trong thay vì kế thừa. Kết quả phải đúng với bất kỳ loại `Set` nào.

```java title="CountingWrapper.java"
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public class CountingWrapper<E> {
    private final Set<E> inner;
    private int added = 0;

    CountingWrapper(Set<E> inner) { this.inner = inner; }

    boolean add(E e) { return false; }                              // TODO
    boolean addAll(Collection<? extends E> c) { return false; }     // TODO
    boolean contains(E e) { return false; }                         // TODO
    int added() { return added; }

    public static void main(String[] args) {
        CountingWrapper<String> h = new CountingWrapper<>(new HashSet<>());
        check("addAll trả về true khi có thay đổi", true, h.addAll(List.of("a", "b", "c")));
        check("đếm đúng", 3, h.added());
        check("thêm trùng trả về false", false, h.add("a"));
        check("lần thêm trùng vẫn được đếm", 4, h.added());
        check("contains", true, h.contains("b"));
        CountingWrapper<Integer> t = new CountingWrapper<>(new TreeSet<>());
        t.addAll(List.of(3, 1, 2));
        check("dùng được với TreeSet", 3, t.added());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Mỗi method chỉ cần đếm rồi chuyển lời gọi cho `inner`.
</details>

<details>
<summary>Lời giải</summary>

Composition chỉ dựa vào **hợp đồng** của `Set`, không dựa vào cách nó được viết bên trong. Đổi lại, class này không phải là một `Set`. Muốn truyền vào chỗ cần `Set` thì phải `implements Set<E>` và chuyển tiếp mọi method.

```java
boolean add(E e) {
    added++;
    return inner.add(e);
}
boolean addAll(Collection<? extends E> c) {
    added += c.size();
    return inner.addAll(c);     // inner gọi add() của chính nó, không phải của class này
}
boolean contains(E e) { return inner.contains(e); }
```
</details>

## Tóm tắt 30 giây

> Kế thừa thể hiện quan hệ "is-a": lớp con dùng lại và mở rộng lớp cha, nhưng không kế thừa constructor và không truy cập được thành phần private. Java chỉ cho kế thừa một class để tránh vấn đề kim cương, nhưng cho cài đặt nhiều interface. Override được quyết định lúc chạy theo kiểu thật của object, overload được quyết định lúc biên dịch. Kế thừa tạo liên kết chặt, nên khi chỉ muốn dùng lại code thì ưu tiên composition.

## Nguồn tham khảo

- [Jenkov: Java Inheritance](https://jenkov.com/tutorials/java/inheritance.html)

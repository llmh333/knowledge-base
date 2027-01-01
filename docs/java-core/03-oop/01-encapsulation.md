---
title: Tính đóng gói (Encapsulation)
sidebar_label: Đóng gói
description: Đóng gói là bảo vệ tính hợp lệ của dữ liệu, không chỉ là private + getter/setter. Tell, don't ask và immutable object.
tags: [oop]
---

## Câu hỏi tự hỏi

- Tính đóng gói là gì? Cho ví dụ thực tế.
- Để field `private` rồi sinh getter/setter cho mọi field có phải là đóng gói không?
- Đóng gói mang lại lợi ích gì?

## Bản chất: object tự bảo vệ dữ liệu của mình

Đóng gói là **giấu trạng thái bên trong** của object, và chỉ cho bên ngoài thay đổi trạng thái thông qua các **hành vi có kiểm soát**. Mục tiêu thật sự là để object luôn ở trạng thái **hợp lệ** (giữ được các bất biến, invariant), dù bị gọi từ đâu.

Hai công cụ của Java để đóng gói:
1. **Access modifier**: để field `private` để không ai sửa trực tiếp được.
2. **Method public có kiểm tra**: là con đường duy nhất để thay đổi trạng thái.

## Getter/setter cho mọi field không phải là đóng gói

```java title="EncapsulationDemo.java"
public class EncapsulationDemo {

    // ❌ "Đóng gói giả": field private nhưng setter mở toang, ai cũng gán được số âm
    static class BadAccount {
        private long balance;
        public long getBalance() { return balance; }
        public void setBalance(long balance) { this.balance = balance; }
    }

    // ✅ Đóng gói thật: chỉ mở ra các HÀNH VI nghiệp vụ, mỗi hành vi tự kiểm tra
    static class Account {
        private long balance;   // không có setter

        public void deposit(long amount) {
            if (amount <= 0) throw new IllegalArgumentException("Số tiền nạp phải dương");
            balance += amount;
        }

        public void withdraw(long amount) {
            if (amount <= 0) throw new IllegalArgumentException("Số tiền rút phải dương");
            if (amount > balance) throw new IllegalStateException("Số dư không đủ");
            balance -= amount;
        }

        public long getBalance() { return balance; }
    }

    public static void main(String[] args) {
        BadAccount bad = new BadAccount();
        bad.setBalance(-1_000_000);                  // trạng thái sai mà không ai ngăn
        System.out.println("Bad: " + bad.getBalance());

        Account acc = new Account();
        acc.deposit(500);
        try {
            acc.withdraw(1_000);
        } catch (IllegalStateException e) {
            System.out.println("Bị chặn: " + e.getMessage());
        }
        System.out.println("Số dư: " + acc.getBalance()); // 500: vẫn hợp lệ
    }
}
```

Với `BadAccount`, quy tắc "số dư không được âm" phải được kiểm tra ở **mọi nơi** gọi `setBalance`. Chỉ cần một chỗ quên là dữ liệu sai. Với `Account`, quy tắc nằm ở **một chỗ duy nhất** và không thể bị vượt qua.

:::tip[Nguyên tắc "Tell, don't ask"]
Thay vì **hỏi** dữ liệu rồi tự xử lý bên ngoài:
```java
if (account.getBalance() >= amount) account.setBalance(account.getBalance() - amount);
```
hãy **bảo** object làm việc đó:
```java
account.withdraw(amount);
```
Logic nghiệp vụ nằm cùng chỗ với dữ liệu nó bảo vệ.
:::

## Đừng để lộ trạng thái bên trong qua getter

```java
public class Team {
    private final List<String> members = new ArrayList<>();

    public List<String> getMembersBad() { return members; }  // ❌ bên ngoài add/clear thoải mái
    public List<String> getMembers() { return List.copyOf(members); } // ✅ trả về bản chỉ đọc
    public void addMember(String name) {                      // ✅ thêm qua hành vi có kiểm tra
        if (members.size() >= 5) throw new IllegalStateException("Đội tối đa 5 người");
        members.add(name);
    }
}
```

Mức đóng gói cao nhất là **immutable object** (`String`, `record`, `LocalDate`): trạng thái được kiểm tra một lần trong constructor và không bao giờ thay đổi nữa.

## Lợi ích

1. **Dữ liệu luôn hợp lệ**: quy tắc nằm ở một chỗ, không bị vượt qua.
2. **Đổi cách cài đặt bên trong mà không ảnh hưởng bên ngoài**: ví dụ đổi `balance` từ `long` sang `BigDecimal` mà các nơi gọi `deposit` không cần sửa gì.
3. **Dễ debug**: trạng thái chỉ đổi qua vài method, nên đặt breakpoint là biết ai đã đổi nó.

:::caution[Bẫy thường gặp]
Trả lời "đóng gói là để field private và có getter/setter" là **chưa đủ** và dễ bị hỏi vặn. Hãy nói tới **mục đích**: bảo vệ tính hợp lệ của dữ liệu, chỉ mở ra hành vi chứ không mở ra dữ liệu.
:::

## Tự kiểm tra

<details>
<summary>Entity JPA thường có setter cho mọi field. Như vậy có vi phạm đóng gói không?</summary>

Về nguyên tắc là có làm yếu đi tính đóng gói. Thực tế nhiều dự án chấp nhận điều đó cho đơn giản. Cách làm tốt hơn: không viết setter public cho field quan trọng (Hibernate truy cập được field trực tiếp), mà thêm method nghiệp vụ như `order.cancel()`, `order.addItem(...)` có kiểm tra quy tắc bên trong.
</details>

<details>
<summary>Đóng gói khác trừu tượng thế nào?</summary>

Đóng gói trả lời câu hỏi "**giấu** cái gì": giấu dữ liệu và chi tiết cài đặt để bảo vệ chúng. Trừu tượng trả lời câu hỏi "**cho thấy** cái gì": chỉ đưa ra những gì cần thiết để dùng, bỏ qua chi tiết không liên quan. Hai khái niệm hỗ trợ nhau: interface là trừu tượng, còn field private bên trong class cài đặt là đóng gói.
</details>

## Thực hành

### 1. Đoán kết quả

Ba getter trả về danh sách theo ba cách. Mỗi dòng in ra gì?

```java title="GetterPredict.java"
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class GetterPredict {
    static class Team {
        private final List<String> members = new ArrayList<>(List.of("An", "Bình"));
        List<String> raw()  { return members; }
        List<String> view() { return Collections.unmodifiableList(members); }
        List<String> copy() { return new ArrayList<>(members); }
        int size() { return members.size(); }
        void join(String name) { members.add(name); }
    }

    public static void main(String[] args) {
        Team t = new Team();
        List<String> raw = t.raw(), view = t.view(), copy = t.copy();
        copy.add("X");
        System.out.println(t.size());                          // (1)
        raw.add("Y");
        System.out.println(t.size());                          // (2)
        t.join("Chi");
        System.out.println(view.size() + " " + copy.size());   // (3)
        try {
            view.add("Z");
        } catch (UnsupportedOperationException e) {
            System.out.println("bị chặn");                     // (4)
        }
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
2
3
4 3
bị chặn
```

- (1) `copy()` trả về list riêng, sửa nó không ảnh hưởng `Team`.
- (2) `raw()` để lộ chính list bên trong. Ai cũng thêm thành viên được mà không qua `join`.
- (3) `view` chỉ là "cửa sổ" nhìn vào list gốc, nên thấy `Y` và `Chi`: 4 phần tử. `copy` là ảnh chụp lúc gọi, chỉ có thêm `X`: 3 phần tử.
- (4) `view` không cho sửa.
</details>

### 2. Sửa lỗi

Giá bán có thể thành số âm dù từng setter đều đã kiểm tra. Sửa để trạng thái sai không thể xảy ra, và bên gọi bị báo lỗi.

```java title="PricedItem.java"
public class PricedItem {
    private int price;
    private int discount;

    void setPrice(int price) {
        if (price <= 0) throw new IllegalArgumentException("Giá phải dương");
        this.price = price;
    }
    void setDiscount(int discount) {
        if (discount < 0) throw new IllegalArgumentException("Giảm giá không được âm");
        this.discount = discount;
    }
    int finalPrice() { return price - discount; }

    public static void main(String[] args) {
        PricedItem item = new PricedItem();
        try {
            item.setPrice(100_000);
            item.setDiscount(150_000);
            System.out.println("Giá bán: " + item.finalPrice());
        } catch (IllegalArgumentException e) {
            System.out.println("Bị chặn: " + e.getMessage());
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Quy tắc "giảm giá không vượt quá giá" liên quan tới **hai field cùng lúc**, nên không setter riêng lẻ nào tự bảo vệ được nếu chỉ kiểm tra tham số của nó. Gom hai field luôn đi cùng nhau vào một hành vi, kiểm tra tất cả rồi mới gán.

```java
void changePricing(int price, int discount) {
    if (price <= 0) throw new IllegalArgumentException("Giá phải dương");
    if (discount < 0 || discount > price) {
        throw new IllegalArgumentException("Giảm giá phải từ 0 tới " + price);
    }
    this.price = price;
    this.discount = discount;
}

item.changePricing(100_000, 150_000);
```
</details>

### 3. Tự viết

Viết `ShoppingCart`: thêm món (cùng tên thì cộng dồn số lượng), bỏ món, tính tổng tiền. Bên ngoài xem được danh sách nhưng không sửa được.

```java title="CartDemo.java"
import java.util.LinkedHashMap;
import java.util.Map;

public class CartDemo {
    static class ShoppingCart {
        private record Line(int quantity, long unitPrice) { }
        private final Map<String, Line> lines = new LinkedHashMap<>();

        void add(String sku, int quantity, long unitPrice) { }      // TODO: từ chối số lượng <= 0
        void remove(String sku) { }                                 // TODO
        long total() { return 0; }                                  // TODO
        Map<String, Integer> quantities() { return new LinkedHashMap<>(); } // TODO: không cho sửa
    }

    static String error(Runnable r) {
        try {
            r.run();
            return "không lỗi";
        } catch (RuntimeException e) {
            return e.getClass().getSimpleName();
        }
    }

    public static void main(String[] args) {
        ShoppingCart cart = new ShoppingCart();
        cart.add("bút", 2, 5_000);
        cart.add("vở", 1, 12_000);
        cart.add("bút", 3, 5_000);
        check("cộng dồn số lượng", 5, cart.quantities().get("bút"));
        check("tổng tiền", 37_000L, cart.total());
        cart.remove("vở");
        check("tổng sau khi bỏ món", 25_000L, cart.total());
        check("số lượng 0 bị từ chối", "IllegalArgumentException", error(() -> cart.add("bút", 0, 5_000)));
        check("không sửa được từ ngoài", "UnsupportedOperationException",
                error(() -> cart.quantities().put("bút", 999)));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `quantities()` tạo một map mới từ `lines`, rồi bọc bằng `Collections.unmodifiableMap`.
</details>

<details>
<summary>Lời giải</summary>

Bên ngoài không biết `Line` tồn tại. Sau này đổi cách lưu bên trong thì không ai phải sửa theo.

```java
void add(String sku, int quantity, long unitPrice) {
    if (quantity <= 0) throw new IllegalArgumentException("Số lượng phải dương");
    Line old = lines.get(sku);
    int before = old == null ? 0 : old.quantity();
    lines.put(sku, new Line(before + quantity, unitPrice));
}
void remove(String sku) { lines.remove(sku); }
long total() {
    long sum = 0;
    for (Line l : lines.values()) sum += l.quantity() * l.unitPrice();
    return sum;
}
Map<String, Integer> quantities() {
    Map<String, Integer> result = new LinkedHashMap<>();
    lines.forEach((sku, l) -> result.put(sku, l.quantity()));
    return java.util.Collections.unmodifiableMap(result);
}
```
</details>

## Tóm tắt 30 giây

> Đóng gói là giấu trạng thái bên trong và chỉ cho thay đổi qua các hành vi có kiểm soát, để object luôn hợp lệ. Không phải cứ field private kèm getter/setter là đóng gói: setter không kiểm tra thì chẳng bảo vệ được gì. Hãy mở ra hành vi nghiệp vụ như `withdraw`, đừng mở ra dữ liệu, đừng trả collection nội bộ ra ngoài, và ưu tiên immutable object.

## Nguồn tham khảo

- [Jenkov: Java Access Modifiers](https://jenkov.com/tutorials/java/access-modifiers.html)
- [Jenkov: Java Fields](https://jenkov.com/tutorials/java/fields.html)

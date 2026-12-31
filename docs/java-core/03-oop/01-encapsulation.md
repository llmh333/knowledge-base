---
title: Tính đóng gói (Encapsulation)
sidebar_label: Đóng gói
description: Đóng gói là bảo vệ tính hợp lệ của dữ liệu, không chỉ là private + getter/setter. Tell, don't ask và immutable object.
tags: [oop, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

:::caution[Bẫy phỏng vấn]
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

## Tóm tắt 30 giây

> Đóng gói là giấu trạng thái bên trong và chỉ cho thay đổi qua các hành vi có kiểm soát, để object luôn hợp lệ. Không phải cứ field private kèm getter/setter là đóng gói: setter không kiểm tra thì chẳng bảo vệ được gì. Hãy mở ra hành vi nghiệp vụ như `withdraw`, đừng mở ra dữ liệu, đừng trả collection nội bộ ra ngoài, và ưu tiên immutable object.

## Nguồn tham khảo

- [Jenkov: Java Access Modifiers](https://jenkov.com/tutorials/java/access-modifiers.html)
- [Jenkov: Java Fields](https://jenkov.com/tutorials/java/fields.html)

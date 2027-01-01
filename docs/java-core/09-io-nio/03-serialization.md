---
title: "Serialization"
description: Chuyển object thành byte với Serializable, ObjectOutputStream và ObjectInputStream, transient, serialVersionUID, constructor không được gọi khi deserialize, lỗ hổng bảo mật, vì sao ngày nay dùng JSON.
tags: [io]
---

## Câu hỏi tự hỏi

- Serialization là gì? Làm sao để một class serialize được?
- `transient` dùng để làm gì?
- `serialVersionUID` là gì? Không khai báo thì sao?
- Tại sao không nên dùng Java serialization cho dữ liệu nhận từ bên ngoài?

## Bản chất

- **Serialization**: chuyển một object (cùng mọi object nó tham chiếu tới) thành **dãy byte**, để lưu vào file, gửi qua mạng, hay đưa vào cache.
- **Deserialization**: dựng lại object từ dãy byte đó.

Trong Java, class phải cài đặt **`Serializable`**. Đây là một **marker interface**: không có method nào, chỉ để đánh dấu "class này cho phép serialize". Nếu một field tham chiếu tới object không `Serializable`, việc serialize sẽ ném `NotSerializableException`.

```java title="SerializationDemo.java"
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serial;
import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public class SerializationDemo {
    static class User implements Serializable {
        @Serial
        private static final long serialVersionUID = 1L;   // phiên bản của "định dạng" class

        private final String username;
        private transient String password;                  // transient: KHÔNG được serialize
        private final List<String> roles = new ArrayList<>();
        private static int instances = 0;                   // static: thuộc class, không được serialize

        User(String username, String password) {
            this.username = username;
            this.password = password;
            instances++;
            System.out.println("  constructor được gọi");
        }

        @Override
        public String toString() {
            return username + " / password=" + password + " / roles=" + roles;
        }
    }

    public static void main(String[] args) throws IOException, ClassNotFoundException {
        User user = new User("an", "secret123");
        user.roles.add("ADMIN");

        // Serialize thành byte
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ObjectOutputStream out = new ObjectOutputStream(bytes)) {
            out.writeObject(user);
        }
        System.out.println("serialize thành " + bytes.size() + " byte");

        // Deserialize: constructor KHÔNG được gọi
        System.out.println("deserialize:");
        try (ObjectInputStream in = new ObjectInputStream(new ByteArrayInputStream(bytes.toByteArray()))) {
            User copy = (User) in.readObject();
            System.out.println("  " + copy);                // password=null vì transient
            System.out.println("  cùng object? " + (copy == user));    // false: object mới hoàn toàn
            System.out.println("  số lần constructor chạy: " + User.instances); // 1
        }
    }
}
```

## Những điểm quan trọng

**`transient`**: field bị bỏ qua khi serialize. Khi deserialize, field đó nhận **giá trị mặc định** (`null`, `0`, `false`). Dùng cho dữ liệu nhạy cảm (mật khẩu), dữ liệu tính lại được (cache), hoặc dữ liệu không serialize được (connection, thread). Field `static` cũng không được serialize, vì nó thuộc về class chứ không thuộc về object.

**Constructor không được gọi**: JVM tạo object trực tiếp từ byte, bỏ qua constructor của class. Mọi kiểm tra hợp lệ trong constructor (ví dụ "tuổi phải dương") đều **bị bỏ qua**. Ngoại lệ: nếu lớp cha **không** `Serializable`, constructor không tham số của lớp cha đó sẽ được gọi.

**`serialVersionUID`**: số phiên bản của class. Khi deserialize, JVM so sánh số này trong dãy byte với số của class hiện tại. Khác nhau thì ném `InvalidClassException`.
- Không khai báo thì JVM **tự tính** từ cấu trúc class (tên, field, method...). Chỉ cần thêm một method là số này thay đổi, và mọi dữ liệu đã lưu trước đó không đọc lại được nữa.
- Vì vậy nên **tự khai báo** (`= 1L`) và chỉ đổi khi thay đổi class theo cách không tương thích.

**Tùy chỉnh**: có thể viết các method private `writeObject`/`readObject` để tự quyết định cách serialize (ví dụ mã hóa trường nhạy cảm, kiểm tra hợp lệ khi đọc), hoặc `readResolve` để giữ singleton không bị nhân bản khi deserialize.

## Vì sao ngày nay ít dùng?

Ngày nay object thường được serialize sang **JSON** hoặc các định dạng khác thay vì dùng serialization của Java. Lý do:

:::caution[Lỗ hổng bảo mật: deserialization]
Deserialize dữ liệu **không tin cậy** là một trong những lỗ hổng nghiêm trọng nhất của Java. Kẻ tấn công gửi một dãy byte được tạo đặc biệt, và trong lúc dựng lại object, chuỗi các method `readObject` của những class có sẵn trên classpath (gọi là "gadget chain") có thể bị lợi dụng để **chạy code tùy ý** trên server. Rất nhiều lỗ hổng lớn (Apache Commons Collections, WebLogic, Jenkins) đến từ đây.

Quy tắc: **không bao giờ dùng `ObjectInputStream` với dữ liệu từ bên ngoài**. Nếu bắt buộc, dùng `ObjectInputFilter` (Java 9) để chỉ cho phép một danh sách class xác định.
:::

Các hạn chế khác:
- **Chỉ Java đọc được**: hệ thống viết bằng ngôn ngữ khác không dùng được dữ liệu này.
- **Gắn chặt với cấu trúc class**: đổi tên field hay package là dữ liệu cũ hỏng.
- **Kích thước lớn và chậm** so với JSON, Protobuf.
- **Bỏ qua constructor**, nên phá vỡ các ràng buộc của class.

| Nhu cầu | Thường dùng |
|---|---|
| API REST, lưu cấu hình | **JSON** (Jackson, xem phần 13) |
| Giao tiếp giữa các service cần hiệu năng cao | Protobuf, Avro |
| Cache (Redis) | JSON hoặc serializer chuyên dụng |

Bạn vẫn nên hiểu `Serializable`, vì nó còn xuất hiện ở nhiều nơi: `HttpSession` của Servlet yêu cầu attribute serialize được (để chia sẻ session giữa các server), một số cấu hình cache, và các class có sẵn như `String`, `ArrayList`, `HashMap` đều `Serializable`.

## Tự kiểm tra

<details>
<summary>Class Order implements Serializable có field Customer customer, nhưng Customer không implements Serializable. Serialize Order thì sao?</summary>

Ném `NotSerializableException` lúc chạy (không phải lúc biên dịch). Cách sửa: cho `Customer` implements `Serializable`, hoặc đánh dấu field `customer` là `transient` nếu không cần lưu.
</details>

<details>
<summary>Lưu object ra file, sau đó thêm một field mới vào class (không khai báo serialVersionUID). Đọc lại file cũ thì sao?</summary>

Ném `InvalidClassException`, vì `serialVersionUID` được tự tính lại và đã khác. Nếu đã khai báo `serialVersionUID` cố định, file cũ đọc được bình thường, và field mới nhận giá trị mặc định.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="SerialPredict.java"
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public class SerialPredict {
    static class Base {                       // KHÔNG Serializable
        int x = 1;
        Base() { System.out.println("constructor Base"); }
    }
    static class Child extends Base implements Serializable {
        int y = 2;
        transient int z = 3;
        Child() { System.out.println("constructor Child"); }
    }
    enum Color { RED }

    @SuppressWarnings("unchecked")
    static <T> T roundTrip(T obj) throws IOException, ClassNotFoundException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ObjectOutputStream out = new ObjectOutputStream(bytes)) { out.writeObject(obj); }
        try (ObjectInputStream in = new ObjectInputStream(new ByteArrayInputStream(bytes.toByteArray()))) {
            return (T) in.readObject();
        }
    }

    public static void main(String[] args) throws Exception {
        Child c = new Child();                                       // (1)
        c.x = 10; c.y = 20; c.z = 30;
        System.out.println("--- đọc lại");
        Child d = roundTrip(c);                                      // (2)
        System.out.println(d.x + " " + d.y + " " + d.z);             // (3)
        List<Child> twice = new ArrayList<>(List.of(c, c));
        List<Child> copy = roundTrip(twice);
        System.out.println(copy.get(0) == copy.get(1));              // (4)
        System.out.println(roundTrip(Color.RED) == Color.RED);       // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
constructor Base
constructor Child
--- đọc lại
constructor Base
1 20 0
constructor Base
true
true
```

- (2) Constructor của `Child` không chạy, nhưng constructor của lớp cha **không** `Serializable` thì có.
- (3) `x` thuộc lớp cha nên không được lưu, trở về 1. `y` được lưu. `z` là `transient` nên về 0, không phải 3.
- (4) Hai phần tử cùng trỏ tới một object thì sau khi đọc lại vẫn vậy. Dòng `constructor Base` chỉ in một lần, vì object chỉ được tạo một lần.
- (5) Enum được lưu theo tên và luôn trả về đúng hằng số đang có.
</details>

### 2. Sửa lỗi

Lưu phiên làm việc thì báo lỗi. Sau khi thêm `transient` cho field gây lỗi, gọi `describe()` lại bị `NullPointerException`. Sửa trọn vẹn.

```java title="SessionBug.java"
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serializable;

public class SessionBug {
    static class Formatter {                          // không Serializable, không nên sửa class này
        String format(String s) { return "[" + s + "]"; }
    }

    static class Session implements Serializable {
        private static final long serialVersionUID = 1L;
        private final String user;
        private Formatter formatter = new Formatter();

        Session(String user) { this.user = user; }
        String describe() { return formatter.format(user); }
    }

    public static void main(String[] args) throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        new ObjectOutputStream(bytes).writeObject(new Session("an"));
        Session copy = (Session) new ObjectInputStream(new ByteArrayInputStream(bytes.toByteArray())).readObject();
        System.out.println(copy.describe());
    }
}
```

<details>
<summary>Lời giải</summary>

Mọi field không `transient` đều phải serialize được. `transient` giải quyết lỗi khi ghi, nhưng khi đọc lại field đó là `null`, vì cả constructor lẫn giá trị khởi tạo đều không chạy. Method private `readObject` là nơi dựng lại nó.

```java
private transient Formatter formatter = new Formatter();

private void readObject(ObjectInputStream in) throws IOException, ClassNotFoundException {
    in.defaultReadObject();
    formatter = new Formatter();              // dựng lại phần không được lưu
}
```
</details>

### 3. Tự viết

Viết định dạng nhị phân của riêng bạn bằng `DataOutputStream`, thay cho serialization. Byte đầu tiên là phiên bản, gặp phiên bản lạ thì từ chối.

```java title="BinaryFormat.java"
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

public class BinaryFormat {
    record Product(int id, String name, long price) { }
    static final int VERSION = 1;

    static byte[] write(List<Product> products) throws IOException { return new byte[0]; }    // TODO
    static List<Product> read(byte[] data) throws IOException { return List.of(); }            // TODO

    static String errorOf(byte[] data) {
        try {
            read(data);
            return "không lỗi";
        } catch (IOException e) {
            return "IOException";
        }
    }

    public static void main(String[] args) throws IOException {
        List<Product> products = List.of(new Product(1, "Bút chì", 5_000), new Product(2, "", Long.MAX_VALUE));
        byte[] data = write(products);
        check("đọc lại đúng", products, read(data));
        check("danh sách rỗng chỉ tốn 5 byte", 5, write(List.of()).length);
        check("phiên bản lạ bị từ chối", "IOException", errorOf(new byte[]{9, 0, 0, 0, 0}));
        byte[] cut = data.length == 0 ? data : java.util.Arrays.copyOf(data, data.length - 3);
        check("dữ liệu bị cắt cụt", "IOException", errorOf(cut));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Ghi số lượng phần tử trước, rồi tới từng phần tử. Đọc theo **đúng thứ tự** đã ghi.
- `DataInputStream` ném `EOFException` (một loại `IOException`) khi thiếu dữ liệu.
</details>

<details>
<summary>Lời giải</summary>

Định dạng này chỉ tạo ra `Product`, nên không có nguy cơ tạo object tùy ý từ dữ liệu lạ như `ObjectInputStream`. Byte phiên bản cho phép thay đổi định dạng về sau. Trong thực tế, JSON hoặc Protobuf thường là lựa chọn hợp lý hơn.

```java
static byte[] write(List<Product> products) throws IOException {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    try (DataOutputStream out = new DataOutputStream(bytes)) {
        out.writeByte(VERSION);
        out.writeInt(products.size());
        for (Product p : products) {
            out.writeInt(p.id());
            out.writeUTF(p.name());
            out.writeLong(p.price());
        }
    }
    return bytes.toByteArray();
}

static List<Product> read(byte[] data) throws IOException {
    try (DataInputStream in = new DataInputStream(new ByteArrayInputStream(data))) {
        int version = in.readByte();
        if (version != VERSION) throw new IOException("Không hỗ trợ phiên bản " + version);
        int size = in.readInt();
        List<Product> products = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            products.add(new Product(in.readInt(), in.readUTF(), in.readLong()));
        }
        return products;
    }
}
```
</details>

## Tóm tắt 30 giây

> Serialization chuyển object thành byte, deserialization dựng lại object từ byte. Class phải implements `Serializable` (marker interface), và mọi field cũng phải serialize được. Field `transient` và `static` không được lưu. Khi deserialize, constructor không chạy. Nên tự khai báo `serialVersionUID` để thay đổi nhỏ không làm hỏng dữ liệu cũ. Không bao giờ deserialize dữ liệu không tin cậy vì có thể bị chạy code từ xa. Ngày nay thường dùng JSON hoặc Protobuf thay thế.

## Nguồn tham khảo

- [Jenkov: Java IO: Serializable](https://jenkov.com/tutorials/java-io/serializable.html)
- [Jenkov: Java IO: ObjectInputStream](https://jenkov.com/tutorials/java-io/objectinputstream.html)
- [Jenkov: Java IO: ObjectOutputStream](https://jenkov.com/tutorials/java-io/objectoutputstream.html)

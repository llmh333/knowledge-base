---
title: "Path và Files"
sidebar_label: Path và Files
description: Path thay cho File, resolve, relativize, normalize, đọc và ghi file bằng một dòng với Files, copy, move, delete, duyệt thư mục với Files.walk, những bẫy khi dùng Files.lines và Files.readAllLines.
tags: [io, nio]
---

## Câu hỏi tự hỏi

- `java.io.File` và `java.nio.file.Path` khác nhau thế nào? Nên dùng cái nào?
- Đọc một file văn bản 5 GB như thế nào để không bị hết bộ nhớ?
- Tại sao phải đóng Stream trả về từ `Files.lines()`?

## Path: đường dẫn tới file hoặc thư mục

`Path` (NIO.2, Java 7) đại diện cho một **đường dẫn**, thay thế cho class cũ `java.io.File`. Tạo một `Path` **không** kiểm tra file có tồn tại hay không.

| Thao tác | Ví dụ | Kết quả |
|---|---|---|
| Tạo | `Path.of("data", "2026", "log.txt")` | `data/2026/log.txt` |
| Nối thêm | `Path.of("/app").resolve("config/app.yml")` | `/app/config/app.yml` |
| Chuẩn hóa | `Path.of("/app/./logs/../config").normalize()` | `/app/config` |
| Đường dẫn tương đối giữa hai path | `Path.of("/app/a").relativize(Path.of("/app/b/c"))` | `../b/c` |
| Thành phần | `getFileName()`, `getParent()`, `getRoot()` | |
| Đường dẫn tuyệt đối | `toAbsolutePath()` | |

`Path.of` (Java 11) và `Paths.get` (Java 7) làm cùng một việc. Ký tự phân cách (`/` hay `\`) tự đúng theo hệ điều hành.

### Vì sao không dùng File?

| `java.io.File` | `java.nio.file.Path` + `Files` |
|---|---|
| `delete()` trả về `false` khi thất bại, **không nói lý do** | `Files.delete()` ném exception cụ thể: `NoSuchFileException`, `DirectoryNotEmptyException`, `AccessDeniedException` |
| Không có copy, move có thay thế | `Files.copy`, `Files.move` với nhiều tùy chọn |
| Hỗ trợ symbolic link và thuộc tính file kém | Hỗ trợ đầy đủ |
| Liệt kê thư mục lớn chậm, trả về cả mảng | `Files.list`, `Files.walk` trả về Stream, xử lý lười |

Hai class chuyển đổi qua lại được: `file.toPath()` và `path.toFile()`.

## Files: thao tác với file bằng một dòng

```java title="FilesDemo.java"
import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryNotEmptyException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

public class FilesDemo {
    public static void main(String[] args) throws IOException {
        Path root = Files.createTempDirectory("files-demo");
        try {
            // Tạo thư mục lồng nhau (không lỗi nếu đã tồn tại)
            Path logs = Files.createDirectories(root.resolve("app/logs"));

            // Ghi và đọc cả file bằng một dòng (Java 11+), mặc định UTF-8
            Path config = root.resolve("app/config.txt");
            Files.writeString(config, "port=8080\nmode=dev\n");
            System.out.println(Files.readString(config).strip().replace('\n', ' '));

            // Ghi thêm vào cuối file
            Files.writeString(config, "debug=true\n", StandardOpenOption.APPEND);
            List<String> lines = Files.readAllLines(config);       // cả file vào bộ nhớ: chỉ cho file nhỏ
            System.out.println(lines);

            // File lớn: đọc lười từng dòng, PHẢI đóng Stream
            Path log = logs.resolve("app.log");
            Files.write(log, Stream.iterate(1, i -> i + 1).limit(1000).map(i -> (i % 10 == 0 ? "ERROR " : "INFO ") + i).toList());
            try (Stream<String> stream = Files.lines(log)) {
                System.out.println("số dòng ERROR: " + stream.filter(l -> l.startsWith("ERROR")).count());
            }
            try (BufferedReader reader = Files.newBufferedReader(log, StandardCharsets.UTF_8)) {
                System.out.println("dòng đầu: " + reader.readLine());
            }

            // Copy và move
            Path backup = root.resolve("app/config.bak");
            Files.copy(config, backup);
            try {
                Files.copy(config, backup);                        // đích đã tồn tại
            } catch (FileAlreadyExistsException e) {
                System.out.println("đã tồn tại: " + root.relativize(Path.of(e.getFile())));
            }
            Files.copy(config, backup, StandardCopyOption.REPLACE_EXISTING);
            Files.move(backup, logs.resolve("config.bak"), StandardCopyOption.REPLACE_EXISTING);

            // Thông tin file
            System.out.println("tồn tại? " + Files.exists(config) + ", kích thước " + Files.size(config) + " byte, thư mục? " + Files.isDirectory(logs));

            // Duyệt cây thư mục
            try (Stream<Path> all = Files.walk(root)) {
                all.filter(Files::isRegularFile).map(root::relativize).sorted().forEach(p -> System.out.println("  " + p));
            }

            // Xóa thư mục không rỗng: lỗi
            try {
                Files.delete(logs);
            } catch (DirectoryNotEmptyException e) {
                System.out.println("không xóa được: thư mục không rỗng");
            }
        } finally {
            // Xóa đệ quy: file con trước, thư mục cha sau (sắp xếp ngược)
            try (Stream<Path> all = Files.walk(root)) {
                all.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            }
            System.out.println("đã dọn dẹp: " + !Files.exists(root));
        }
    }
}
```

## Những method hay dùng

| Nhóm | Method |
|---|---|
| Đọc | `readString`, `readAllLines`, `readAllBytes` (cả file), `lines` (lười), `newBufferedReader`, `newInputStream` |
| Ghi | `writeString`, `write`, `newBufferedWriter`, `newOutputStream` (kèm `StandardOpenOption`: `APPEND`, `CREATE_NEW`, `TRUNCATE_EXISTING`) |
| Tạo | `createFile`, `createDirectory`, `createDirectories`, `createTempFile`, `createTempDirectory` |
| Copy, move, xóa | `copy`, `move` (kèm `REPLACE_EXISTING`, `ATOMIC_MOVE`), `delete`, `deleteIfExists` |
| Kiểm tra | `exists`, `isRegularFile`, `isDirectory`, `isReadable`, `size`, `getLastModifiedTime` |
| Duyệt | `list` (một cấp), `walk` (đệ quy), `find` (đệ quy có điều kiện), `walkFileTree` (kiểm soát chi tiết bằng visitor) |

:::caution[Bẫy thường gặp]
- **`readAllLines`/`readString`/`readAllBytes` nạp cả file vào bộ nhớ.** File vài GB sẽ gây `OutOfMemoryError`. Với file lớn, dùng `Files.lines()` hoặc `newBufferedReader()` để xử lý từng dòng.
- **Stream từ `Files.lines()`, `Files.list()`, `Files.walk()` giữ file hoặc thư mục đang mở.** Phải đóng bằng try-with-resources, nếu không sẽ rò rỉ file handle. Đây là trường hợp hiếm hoi một Stream của Stream API cần được đóng.
- **`Files.delete()` không xóa được thư mục không rỗng.** Phải xóa các file con trước, ví dụ duyệt bằng `Files.walk` rồi sắp xếp ngược như trong demo.
- **Kiểm tra `exists()` rồi mới tạo file là check-then-act**: giữa hai lời gọi, tiến trình khác có thể đã tạo file. Dùng `createFile` hoặc `StandardOpenOption.CREATE_NEW`, chúng kiểm tra và tạo trong một thao tác nguyên tử, ném `FileAlreadyExistsException` nếu đã có.
- **Đường dẫn do người dùng gửi lên** (tên file upload) có thể chứa `../` để thoát ra ngoài thư mục cho phép (path traversal). Hãy `normalize()` rồi kiểm tra kết quả vẫn `startsWith` thư mục gốc.
:::

## Tự kiểm tra

<details>
<summary>Đếm số dòng chứa chữ "ERROR" trong một file log 10 GB thế nào?</summary>

`try (Stream<String> lines = Files.lines(path)) { return lines.filter(l -> l.contains("ERROR")).count(); }`. `Files.lines` đọc lười từng dòng qua buffer nên bộ nhớ dùng gần như không đổi. Không dùng `readAllLines`.
</details>

<details>
<summary>Path.of("/uploads").resolve(userFileName) với userFileName = "../etc/passwd" cho ra gì?</summary>

`/uploads/../etc/passwd`, và sau khi `normalize()` là `/etc/passwd`, nằm ngoài thư mục `uploads`. Đây là lỗ hổng path traversal. Phải chuẩn hóa rồi kiểm tra `result.startsWith(Path.of("/uploads"))`, hoặc chỉ dùng phần tên file (`getFileName()`), hoặc tự sinh tên file mới.
</details>

## Thực hành

### 1. Đoán kết quả

Các đường dẫn này không cần tồn tại. Hàm `p` đổi dấu `\` thành `/` để kết quả giống nhau trên Windows và Linux.

```java title="PathPredict.java"
import java.nio.file.Path;

public class PathPredict {
    static void p(Object o) { System.out.println(String.valueOf(o).replace('\\', '/')); }

    public static void main(String[] args) {
        Path base = Path.of("data", "orders");
        p(base.resolve("2026/a.csv"));                             // (1)
        p(base.resolve("/tmp/a.csv"));                             // (2)
        p(base.resolveSibling("users"));                           // (3)
        p(base.resolve("../secret/./x.txt").normalize());          // (4)
        p(Path.of("data/orders").relativize(Path.of("data/users/u.csv"))); // (5)
        Path file = Path.of("a/b/report.tar.gz");
        p(file.getFileName() + " " + file.getParent() + " " + file.getNameCount()); // (6)
        p(Path.of("data/orders-old").startsWith("data/orders"));   // (7)
        p("data/orders-old".startsWith("data/orders"));            // (8)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
data/orders/2026/a.csv
/tmp/a.csv
data/users
data/secret/x.txt
../users/u.csv
report.tar.gz a/b 3
false
true
```

- (2) `resolve` với đường dẫn bắt đầu từ gốc thì **bỏ hẳn** phần bên trái. Nếu phần này do người dùng gửi lên thì rất nguy hiểm.
- (4) `normalize` xử lý `..` và `.` trên chuỗi, không đụng tới ổ đĩa.
- (5) Đường đi từ thư mục thứ nhất tới file thứ hai.
- (7) `Path.startsWith` so sánh từng **thành phần**, (8) còn `String.startsWith` so sánh từng ký tự.
</details>

### 2. Sửa lỗi

Chỉ được đọc file trong thư mục `uploads`, nhưng hai kiểu tấn công dưới đây vẫn lọt.

```java title="UploadGuard.java"
import java.nio.file.Path;

public class UploadGuard {
    static final Path ROOT = Path.of("/srv/uploads");

    static boolean allowed(String name) {
        Path target = ROOT.resolve(name);
        return target.toString().startsWith(ROOT.toString());
    }

    public static void main(String[] args) {
        System.out.println("anh.png: " + allowed("anh.png") + " (mong đợi true)");
        System.out.println("../../etc/passwd: " + allowed("../../etc/passwd") + " (mong đợi false)");
        System.out.println("../uploads-private/a: " + allowed("../uploads-private/a") + " (mong đợi false)");
        System.out.println("/etc/passwd: " + allowed("/etc/passwd") + " (mong đợi false)");
    }
}
```

<details>
<summary>Lời giải</summary>

Không `normalize` thì chuỗi vẫn bắt đầu bằng `/srv/uploads` dù có `..` phía sau. Chỉ `normalize` mà vẫn so bằng chuỗi thì `/srv/uploads-private` lọt qua. Cần cả hai: `normalize()` và `Path.startsWith`.

An toàn hơn nữa là không dùng tên do người dùng đặt: tự sinh tên file, còn tên gốc thì lưu vào database.

```java
Path target = ROOT.resolve(name).normalize();
return target.startsWith(ROOT) && !target.equals(ROOT);
```
</details>

### 3. Tự viết

Viết `sizeByExtension`: tổng dung lượng theo phần mở rộng của mọi file trong thư mục, kể cả thư mục con. Không có phần mở rộng thì gom vào `"khác"`.

```java title="SizeByExtension.java"
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class SizeByExtension {
    static Map<String, Long> sizeByExtension(Path root) throws IOException {
        return Map.of();    // TODO
    }

    public static void main(String[] args) throws IOException {
        Path root = Files.createTempDirectory("size-demo");
        try {
            Files.createDirectories(root.resolve("sub/deep.d"));
            Files.writeString(root.resolve("a.txt"), "12345");
            Files.writeString(root.resolve("sub/b.TXT"), "123");
            Files.writeString(root.resolve("sub/deep.d/c.log"), "1234567");
            Files.writeString(root.resolve("README"), "12");
            Files.writeString(root.resolve(".gitignore"), "1");
            check("theo phần mở rộng", "{khác=3, log=7, txt=8}", sizeByExtension(root).toString());
            Path empty = Files.createDirectory(root.resolve("empty"));
            check("thư mục rỗng", Map.of(), sizeByExtension(empty));
        } finally {
            try (Stream<Path> all = Files.walk(root)) {
                all.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            }
        }
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `Files.walk` trả về cả thư mục, phải lọc bằng `isRegularFile`, và phải được đóng.
- `Files.size` ném `IOException`, nên cần bọc lại khi dùng trong Stream.
- Với `.gitignore`, dấu chấm ở vị trí 0 không phải phần mở rộng.
</details>

<details>
<summary>Lời giải</summary>

Điều kiện `dot <= 0` gộp hai trường hợp: không có dấu chấm (-1), và dấu chấm ở đầu (0).

```java
static Map<String, Long> sizeByExtension(Path root) throws IOException {
    try (Stream<Path> files = Files.walk(root)) {
        return files.filter(Files::isRegularFile)
                .collect(Collectors.groupingBy(SizeByExtension::extension, TreeMap::new,
                        Collectors.summingLong(SizeByExtension::size)));
    }
}

static String extension(Path file) {
    String name = file.getFileName().toString();
    int dot = name.lastIndexOf('.');
    return dot <= 0 ? "khác" : name.substring(dot + 1).toLowerCase();
}

static long size(Path file) {
    try {
        return Files.size(file);
    } catch (IOException e) {
        throw new UncheckedIOException(e);
    }
}
```
</details>

## Tóm tắt 30 giây

> `Path` đại diện cho đường dẫn và thay thế `java.io.File`. Các thao tác `resolve`, `normalize`, `relativize` làm việc với đường dẫn mà không cần file tồn tại. Class `Files` đọc và ghi file bằng một dòng (`readString`, `writeString`), copy, move, xóa, và báo lỗi bằng exception cụ thể. `readAllLines` nạp cả file vào bộ nhớ, nên với file lớn hãy dùng `Files.lines` hoặc `newBufferedReader`. Stream trả về từ `lines`, `list`, `walk` phải được đóng.

## Nguồn tham khảo

- [Jenkov: Java NIO Path](https://jenkov.com/tutorials/java-nio/path.html)
- [Jenkov: Java NIO Files](https://jenkov.com/tutorials/java-nio/files.html)

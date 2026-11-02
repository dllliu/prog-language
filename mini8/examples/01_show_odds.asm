; total = 0; i = 1
; while i < 20:
;     i = i + 2
;     print(i)

LDI R1, 1       ; R1 = i
LDI R2, 19       ; R2 = upper bound (exclusive)
LDI R3, 2       ; R3 = step
OUT R1
loop:
CMP R1, R2
JGE finish
ADD R1, R3
OUT R1
JMP loop
finish:
HALT

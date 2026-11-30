import Image from "next/image";
import { Fragment } from "react";

import { RASHI } from "@/lib/rashi";

import styles from "./SignName.module.css";

/**
 * A sign's name in bold with its picture before it, so a lagna or rashi is easy to spot at a
 * glance. The picture is decoration: the name is what is read out.
 */
export function SignName({ sign, name }: { sign: string; name: string }) {
  const image = RASHI.find((rashi) => rashi.key === sign)?.image;
  return (
    <span className={styles.sign} data-sign={sign}>
      {image && <Image src={image} alt="" width={22} height={22} className={styles.icon} />}
      <strong>{name}</strong>
    </span>
  );
}

/**
 * A sentence from the dictionary with its {placeholder} drawn as the sign, for example
 * "Lagna {sign}" with the Simha picture and name in bold. The text around it stays as written,
 * so word order follows the language.
 */
export function withSign(template: string, placeholder: string, sign: string, name: string) {
  const parts = template.split(`{${placeholder}}`);
  return parts.map((part, index) => (
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 && <SignName sign={sign} name={name} />}
    </Fragment>
  ));
}

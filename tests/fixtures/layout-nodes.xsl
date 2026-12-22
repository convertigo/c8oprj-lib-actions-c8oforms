<?xml version="1.0" encoding="UTF-8"?>
<!--
	A neutral template for the tests of the layout settings of the Send an email action (convertigo/C8oForms#2206 #2215 #2241
	#2242 #2243): it reads the nodes a custom template may read, as a custom template finds them (//name), and lists them, one
	line each: "name=value", "name=(none)" for a node the sequence did not write. The footer is written as it is, as a template
	shows it.
-->
<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">
	<xsl:output encoding="UTF-8" indent="no" media-type="text/html" method="html"/>
	<xsl:template match="document">
		<html>
			<body>
				<ul id="layout-nodes">
					<xsl:call-template name="node"><xsl:with-param name="name" select="'formName'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailLogo'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailShowLogo'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailLogoWidth'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailLogoHeight'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailLogoAlign'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailLogoAlt'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailShowTitle'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailTitle'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailTitleAlign'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailBodyTitle'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailShowFooter'"/></xsl:call-template>
					<xsl:call-template name="node"><xsl:with-param name="name" select="'emailFooterAlign'"/></xsl:call-template>
				</ul>
				<div id="layout-footer"><xsl:value-of select="//emailFooter" disable-output-escaping="yes"/></div>
				<div id="layout-body"><xsl:value-of select="//emailBodyPrefix" disable-output-escaping="yes"/></div>
			</body>
		</html>
	</xsl:template>
	<xsl:template name="node">
		<xsl:param name="name"/>
		<xsl:variable name="nodes" select="//*[local-name() = $name]"/>
		<li>
			<xsl:value-of select="$name"/>
			<xsl:text>=</xsl:text>
			<xsl:choose>
				<xsl:when test="count($nodes) = 0">(none)</xsl:when>
				<xsl:otherwise><xsl:value-of select="$nodes[1]"/></xsl:otherwise>
			</xsl:choose>
		</li>
	</xsl:template>
</xsl:stylesheet>
